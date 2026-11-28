from datetime import datetime, timedelta, timezone
import hmac

from flask import Blueprint, current_app, g, jsonify, request
from sqlalchemy import select, update

from auth.rate_limit import consume_limit
from auth.audit import write_audit
from auth.security import (
    hash_password,
    hash_token,
    new_token,
    normalize_email,
    validate_password,
    verify_password,
)
from models.password_reset_token import PasswordResetToken
from models.user import User
from models.user_session import UserSession

auth_bp = Blueprint('auth', __name__)
SESSION_COOKIE = 'pslts_session'
PREAUTH_COOKIE = 'preauth_csrf'
SESSION_MAX_AGE = 8 * 60 * 60
RESET_TOKEN_AGE = 30 * 60


def _now():
    return datetime.now(timezone.utc)


def _session_factory():
    return current_app.extensions.get('session_factory')


def _secure_cookie():
    return bool(current_app.config.get('SESSION_COOKIE_SECURE', False))


def _user_payload(user):
    return {'id': str(user.id), 'email': user.email, 'role': user.role}


def _csrf_matches(token, expected_hash):
    return bool(token and expected_hash and hmac.compare_digest(hash_token(token), expected_hash))


def _set_session_cookie(response, token):
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_MAX_AGE,
        httponly=True,
        secure=_secure_cookie(),
        samesite='Lax',
        path='/',
    )


def _require_preauth_csrf():
    token = request.headers.get('X-CSRF-Token')
    if getattr(g, 'user_session', None) is not None and _csrf_matches(token, g.user_session.csrf_token_hash):
        return True
    cookie_token = request.cookies.get(PREAUTH_COOKIE, '')
    expiry = current_app.extensions.get('preauth_csrf_expiry', {}).get(hash_token(cookie_token))
    return bool(expiry and expiry > _now() and _csrf_matches(token, hash_token(cookie_token)))


def _json_object():
    payload = request.get_json(silent=True)
    return payload if isinstance(payload, dict) else None


def _generic_reset_response():
    return jsonify(message='If the account exists, reset instructions will be sent.'), 202


def load_request_user():
    g.current_user = None
    g.user_session = None
    token = request.cookies.get(SESSION_COOKIE)
    factory = _session_factory()
    if not token or factory is None:
        return
    with factory() as session:
        user_session = session.scalar(select(UserSession).where(
            UserSession.token_hash == hash_token(token),
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > _now(),
        ))
        if user_session is None:
            return
        user = session.scalar(select(User).where(User.id == user_session.user_id, User.is_active.is_(True)))
        if user is None or user.must_reset_password:
            return
        user_session.last_seen_at = _now()
        session.commit()
        g.current_user = user
        g.user_session = user_session


def protect_api_request():
    load_request_user()
    if not current_app.config.get('AUTH_REQUIRED') or not request.path.startswith('/api/v1/'):
        return None
    if request.path.startswith('/api/v1/auth/'):
        return None
    if g.current_user is None:
        return jsonify(error={'code': 'authentication_required', 'message': 'Authentication required.'}), 401
    if request.method in {'POST', 'PUT', 'PATCH', 'DELETE'}:
        if not _csrf_matches(request.headers.get('X-CSRF-Token'), g.user_session.csrf_token_hash):
            return jsonify(error={'code': 'csrf_failed', 'message': 'CSRF validation failed.'}), 403
    return None


@auth_bp.get('/csrf')
def csrf():
    token = new_token()
    response = jsonify(csrf_token=token)
    if getattr(g, 'user_session', None) is not None:
        with _session_factory()() as session:
            user_session = session.get(UserSession, g.user_session.id)
            user_session.csrf_token_hash = hash_token(token)
            session.commit()
        response.set_cookie(PREAUTH_COOKIE, '', max_age=0, path='/api/v1/auth')
    else:
        current_app.extensions.setdefault('preauth_csrf_expiry', {})[hash_token(token)] = _now() + timedelta(minutes=10)
        response.set_cookie(
            PREAUTH_COOKIE,
            token,
            max_age=600,
            httponly=False,
            secure=_secure_cookie(),
            samesite='Lax',
            path='/api/v1/auth',
        )
    return response, 200


@auth_bp.post('/login')
def login():
    if not _require_preauth_csrf():
        return jsonify(error={'code': 'csrf_failed', 'message': 'CSRF validation failed.'}), 403
    payload = _json_object()
    if payload is None:
        return jsonify(error={'code': 'invalid_json', 'message': 'JSON object required.'}), 400
    email = normalize_email(payload.get('email', '')) if isinstance(payload.get('email'), str) else ''
    password = payload.get('password')
    factory = _session_factory()
    if factory is None:
        return jsonify(error={'code': 'auth_unavailable', 'message': 'Authentication is unavailable.'}), 503
    with factory() as session:
        if not consume_limit(session, 'login_ip', request.remote_addr or '', 10, 60) or not consume_limit(session, 'login_email', email, 10, 60):
            session.commit()
            return jsonify(error={'code': 'rate_limited', 'message': 'Too many requests.'}), 429
        user = session.scalar(select(User).where(User.email == email, User.is_active.is_(True)).with_for_update())
        if user is None or not isinstance(password, str) or not verify_password(user.password_hash, password):
            session.commit()
            return jsonify(error={'code': 'invalid_credentials', 'message': 'Invalid email or password.'}), 401
        if user.must_reset_password:
            session.commit()
            return jsonify(error={'code': 'password_reset_required', 'message': 'Password reset required.'}), 403
        if g.user_session is not None:
            session.execute(update(UserSession).where(UserSession.id == g.user_session.id).values(revoked_at=_now()))
        raw_session = new_token()
        raw_csrf = new_token()
        session.add(UserSession(
            user_id=user.id,
            token_hash=hash_token(raw_session),
            csrf_token_hash=hash_token(raw_csrf),
            expires_at=_now() + timedelta(seconds=SESSION_MAX_AGE),
        ))
        write_audit(session, actor_user_id=user.id, action='login', entity='auth', succeeded=True)
        session.commit()
    response = jsonify(user=_user_payload(user), csrf_token=raw_csrf)
    _set_session_cookie(response, raw_session)
    response.set_cookie(PREAUTH_COOKIE, '', max_age=0, path='/api/v1/auth')
    return response, 200


@auth_bp.get('/session')
def session_status():
    user = getattr(g, 'current_user', None)
    if user is None:
        return jsonify(user=None), 200
    return jsonify(user=_user_payload(user)), 200


@auth_bp.post('/logout')
def logout():
    if getattr(g, 'user_session', None) is None:
        return jsonify(error={'code': 'authentication_required', 'message': 'Authentication required.'}), 401
    if not _csrf_matches(request.headers.get('X-CSRF-Token'), g.user_session.csrf_token_hash):
        return jsonify(error={'code': 'csrf_failed', 'message': 'CSRF validation failed.'}), 403
    if g.user_session is not None:
        factory = _session_factory()
        with factory() as session:
            session.execute(update(UserSession).where(UserSession.id == g.user_session.id).values(revoked_at=_now()))
            write_audit(session, actor_user_id=g.current_user.id, action='logout', entity='auth', succeeded=True)
            session.commit()
    response = jsonify(message='Logged out.')
    response.delete_cookie(SESSION_COOKIE, path='/')
    return response, 200


@auth_bp.post('/reset-request')
def reset_request():
    if not _require_preauth_csrf():
        return jsonify(error={'code': 'csrf_failed', 'message': 'CSRF validation failed.'}), 403
    payload = _json_object()
    if payload is None:
        return jsonify(error={'code': 'invalid_json', 'message': 'JSON object required.'}), 400
    email = normalize_email(payload.get('email', '')) if isinstance(payload.get('email'), str) else ''
    factory = _session_factory()
    if factory is None:
        return _generic_reset_response()
    with factory() as session:
        if not consume_limit(session, 'reset_ip', request.remote_addr or '', 5, 3600) or not consume_limit(session, 'reset_email', email, 5, 3600):
            session.commit()
            return jsonify(error={'code': 'rate_limited', 'message': 'Too many requests.'}), 429
        user = session.scalar(select(User).where(User.email == email, User.is_active.is_(True)))
        if user is not None:
            session.query(PasswordResetToken).filter(
                PasswordResetToken.user_id == user.id,
                PasswordResetToken.used_at.is_(None),
            ).update({'used_at': _now()})
            raw_token = new_token()
            session.add(PasswordResetToken(
                user_id=user.id,
                token_hash=hash_token(raw_token),
                expires_at=_now() + timedelta(seconds=RESET_TOKEN_AGE),
                requested_ip=request.remote_addr,
            ))
            current_app.extensions.setdefault('reset_delivery_sink', []).append({'email': user.email, 'token': raw_token})
        session.commit()
    return _generic_reset_response()


@auth_bp.post('/reset-password')
def reset_password():
    if not _require_preauth_csrf():
        return jsonify(error={'code': 'csrf_failed', 'message': 'CSRF validation failed.'}), 403
    payload = _json_object()
    if payload is None:
        return jsonify(error={'code': 'invalid_json', 'message': 'JSON object required.'}), 400
    token = payload.get('token')
    password = payload.get('password')
    password_error = validate_password(password)
    if not isinstance(token, str) or password_error:
        return jsonify(error={'code': 'validation_error', 'message': password_error or 'Reset token is required.'}), 400
    factory = _session_factory()
    if factory is None:
        return jsonify(error={'code': 'auth_unavailable', 'message': 'Authentication is unavailable.'}), 503
    with factory() as session:
        reset = session.scalar(select(PasswordResetToken).where(
            PasswordResetToken.token_hash == hash_token(token),
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > _now(),
        ).with_for_update())
        if reset is None:
            return jsonify(error={'code': 'invalid_reset_token', 'message': 'Invalid or expired reset token.'}), 400
        user = session.scalar(select(User).where(User.id == reset.user_id).with_for_update())
        user.password_hash = hash_password(password)
        user.must_reset_password = False
        reset.used_at = _now()
        session.query(UserSession).filter(UserSession.user_id == user.id, UserSession.revoked_at.is_(None)).update({'revoked_at': _now()})
        write_audit(session, actor_user_id=user.id, action='password_reset', entity='auth', succeeded=True)
        session.commit()
    return jsonify(message='Password reset.'), 200
