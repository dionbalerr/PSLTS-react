import hashlib
import secrets

from werkzeug.security import check_password_hash, generate_password_hash

MIN_PASSWORD_LENGTH = 12
MAX_PASSWORD_LENGTH = 128


def normalize_email(email):
    return email.strip().lower()


def validate_password(password):
    if not isinstance(password, str) or not password.strip():
        return 'Password is required.'
    if len(password) < MIN_PASSWORD_LENGTH:
        return f'Password must be at least {MIN_PASSWORD_LENGTH} characters.'
    if len(password) > MAX_PASSWORD_LENGTH:
        return f'Password must not exceed {MAX_PASSWORD_LENGTH} characters.'
    return None


def hash_password(password):
    return generate_password_hash(password, method='scrypt')


def verify_password(password_hash, password):
    return check_password_hash(password_hash, password)


def new_token():
    return secrets.token_urlsafe(32)


def hash_token(token):
    return hashlib.sha256(token.encode('utf-8')).hexdigest()
