from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from auth.security import hash_token
from models.rate_limit import AuthRateLimit


def consume_limit(session, action, key, limit, window_seconds):
    now = datetime.now(timezone.utc)
    epoch_seconds = int(now.timestamp())
    window_start = datetime.fromtimestamp(
        epoch_seconds - (epoch_seconds % window_seconds),
        timezone.utc,
    )
    key_hash = hash_token(key)
    session.execute(insert(AuthRateLimit).values(
        action=action,
        key_hash=key_hash,
        window_start=window_start,
        count=0,
        updated_at=now,
    ).on_conflict_do_nothing(
        index_elements=['action', 'key_hash', 'window_start'],
    ))
    row = session.execute(
        select(AuthRateLimit)
        .where(
            AuthRateLimit.action == action,
            AuthRateLimit.key_hash == key_hash,
            AuthRateLimit.window_start == window_start,
        )
        .with_for_update()
    ).scalar_one_or_none()
    if row is None:
        return False
    if row.count >= limit:
        return False
    row.count += 1
    row.updated_at = now
    return True
