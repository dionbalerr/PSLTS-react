from auth.security import (
    hash_password,
    hash_token,
    normalize_email,
    new_token,
    validate_password,
    verify_password,
)
from app import create_app
from repositories.drivers import DriverRepository


def test_email_normalization():
    assert normalize_email('  User@Example.COM ') == 'user@example.com'


def test_password_policy_and_scrypt_hash():
    assert validate_password('short') is not None
    assert validate_password('valid password 123') is None
    password_hash = hash_password('valid password 123')
    assert password_hash.startswith('scrypt:')
    assert verify_password(password_hash, 'valid password 123')
    assert not verify_password(password_hash, 'wrong password 123')


def test_tokens_are_random_and_hashed():
    token = new_token()
    assert token != new_token()
    assert hash_token(token) != token
    assert len(hash_token(token)) == 64


def test_auth_routes_reject_non_object_json_without_database():
    app = create_app(DriverRepository())
    app.config.update(TESTING=True, AUTH_REQUIRED=True)
    client = app.test_client()
    csrf_response = client.get('/api/v1/auth/csrf')
    token = csrf_response.json['csrf_token']

    response = client.post('/api/v1/auth/login', json=[], headers={'X-CSRF-Token': token})

    assert response.status_code == 400
    assert response.json['error']['code'] == 'invalid_json'


def test_reset_password_reports_auth_unavailable_without_database():
    app = create_app(DriverRepository())
    app.config.update(TESTING=True, AUTH_REQUIRED=True)
    client = app.test_client()
    csrf_response = client.get('/api/v1/auth/csrf')
    token = csrf_response.json['csrf_token']

    response = client.post(
        '/api/v1/auth/reset-password',
        json={'token': 'token', 'password': 'valid password 123'},
        headers={'X-CSRF-Token': token},
    )

    assert response.status_code == 503
    assert response.json['error']['code'] == 'auth_unavailable'
