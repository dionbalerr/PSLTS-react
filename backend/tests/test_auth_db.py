import pytest
from sqlalchemy import text

pytest_plugins = ('test_drivers_db',)

from auth.security import hash_password
from models.user import User


@pytest.fixture
def auth_client(db_client):
    app = db_client.application
    app.config['AUTH_REQUIRED'] = True
    session_factory = app.extensions['session_factory']
    engine = session_factory.kw['bind']
    with engine.begin() as connection:
        connection.execute(text('TRUNCATE TABLE audit_logs, auth_rate_limits, password_reset_tokens, user_sessions, users CASCADE'))
    with session_factory() as session:
        session.add(User(
            email='editor@example.com',
            password_hash=hash_password('valid password 123'),
            role='Editor',
        ))
        session.commit()
    yield db_client
    with engine.begin() as connection:
        connection.execute(text('TRUNCATE TABLE audit_logs, auth_rate_limits, password_reset_tokens, user_sessions, users CASCADE'))


def get_preauth_csrf(client):
    response = client.get('/api/v1/auth/csrf')
    assert response.status_code == 200
    return response.json['csrf_token']


def login(client):
    csrf_token = get_preauth_csrf(client)
    response = client.post(
        '/api/v1/auth/login',
        json={'email': 'editor@example.com', 'password': 'valid password 123'},
        headers={'X-CSRF-Token': csrf_token},
    )
    assert response.status_code == 200
    return response.json['csrf_token']


@pytest.mark.db
def test_auth_login_protects_crud_and_logout_revokes_session(auth_client):
    csrf_token = login(auth_client)

    protected_response = auth_client.post(
        '/api/v1/drivers',
        json={'DRIVER_NO': 'AUTH-001', 'NAME': 'Auth Driver'},
        headers={'X-CSRF-Token': csrf_token},
    )
    assert protected_response.status_code == 201
    assert auth_client.post('/api/v1/auth/logout', headers={'X-CSRF-Token': csrf_token}).status_code == 200
    assert auth_client.get('/api/v1/drivers').status_code == 401


@pytest.mark.db
def test_auth_rejects_missing_csrf(auth_client):
    preauth_csrf = get_preauth_csrf(auth_client)

    response = auth_client.post(
        '/api/v1/auth/login',
        json={'email': 'editor@example.com', 'password': 'valid password 123'},
        headers={'X-CSRF-Token': preauth_csrf + 'wrong'},
    )

    assert response.status_code == 403


@pytest.mark.db
def test_auth_reset_token_is_single_use(auth_client):
    preauth_csrf = get_preauth_csrf(auth_client)
    request_response = auth_client.post(
        '/api/v1/auth/reset-request',
        json={'email': 'editor@example.com'},
        headers={'X-CSRF-Token': preauth_csrf},
    )
    assert request_response.status_code == 202
    raw_token = auth_client.application.extensions['reset_delivery_sink'][-1]['token']

    reset_response = auth_client.post(
        '/api/v1/auth/reset-password',
        json={'token': raw_token, 'password': 'new valid password 123'},
        headers={'X-CSRF-Token': preauth_csrf},
    )
    replay_response = auth_client.post(
        '/api/v1/auth/reset-password',
        json={'token': raw_token, 'password': 'another valid password 123'},
        headers={'X-CSRF-Token': preauth_csrf},
    )

    assert reset_response.status_code == 200
    assert replay_response.status_code == 400
