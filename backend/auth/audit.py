from models.audit_log import AuditLog


def write_audit(session, *, actor_user_id, action, entity, record_id=None, business_id=None,
                before_data=None, after_data=None, succeeded=True, failure_code=None):
    session.add(AuditLog(
        actor_user_id=actor_user_id,
        action=action,
        entity=entity,
        record_id=record_id,
        business_id=business_id,
        before_data=before_data,
        after_data=after_data,
        succeeded=succeeded,
        failure_code=failure_code,
    ))


def record_audit(session_factory, *, actor_user_id, action, entity, record_id=None,
                 business_id=None, before_data=None, after_data=None, succeeded=True,
                 failure_code=None):
    with session_factory() as session:
        write_audit(
            session,
            actor_user_id=actor_user_id,
            action=action,
            entity=entity,
            record_id=record_id,
            business_id=business_id,
            before_data=before_data,
            after_data=after_data,
            succeeded=succeeded,
            failure_code=failure_code,
        )
        session.commit()
