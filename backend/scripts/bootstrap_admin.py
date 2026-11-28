import argparse
import getpass
import sys
from pathlib import Path

from sqlalchemy import select

sys.path.insert(0, str(Path(__file__).parents[1]))

from auth.security import hash_password, normalize_email, validate_password
from db import create_session_factory
from models.user import User


def parse_args():
    parser = argparse.ArgumentParser(description='Create the first PSLTS administrator.')
    parser.add_argument('--email', required=True)
    return parser.parse_args()


def main():
    args = parse_args()
    email = normalize_email(args.email)
    if not email or '@' not in email:
        raise SystemExit('Valid email required.')

    password = getpass.getpass('Admin password: ')
    password_error = validate_password(password)
    if password_error:
        raise SystemExit(password_error)
    confirmation = getpass.getpass('Confirm admin password: ')
    if password != confirmation:
        raise SystemExit('Passwords do not match.')

    session_factory = create_session_factory()
    with session_factory() as session:
        existing_admin = session.scalar(
            select(User)
            .where(User.role == 'Admin', User.is_active.is_(True))
            .with_for_update()
        )
        if existing_admin is not None:
            raise SystemExit('An active Admin already exists.')
        session.add(User(
            email=email,
            password_hash=hash_password(password),
            role='Admin',
            is_active=True,
            must_reset_password=False,
        ))
        session.commit()

    print(f'Created Admin: {email}')


if __name__ == '__main__':
    main()
