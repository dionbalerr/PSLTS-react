from datetime import datetime, timezone

from sqlalchemy import func, select

from master_data_config import MASTER_DATA_CONFIG
from models.audit_log import AuditLog
from models.driver import Driver


ENTITY_LABELS = {
    'drivers': 'Driver',
    'delivery_sites': 'Delivery site',
    'suppliers': 'Supplier',
    'clients': 'Client',
}


class SqlAlchemyDashboardRepository:
    def __init__(self, session_factory):
        self._session_factory = session_factory

    def get_dashboard(self, role):
        with self._session_factory() as session:
            counts = {
                resource: session.scalar(
                    select(func.count()).select_from(config['model']).where(config['model'].deleted.is_(False))
                )
                for resource, config in self._resource_configs()
            }
            return {
                'counts': counts,
                'recent_entries': self._recent_entries(session),
                'recent_changes': self._recent_changes(session) if role == 'Admin' else {
                    'status': 'unavailable',
                    'items': [],
                },
            }

    @staticmethod
    def _resource_configs():
        return [
            ('drivers', {
                'model': Driver,
                'id_column': Driver.driver_no,
            }),
            *[
                (resource, {
                    'model': config['model'],
                    'id_column': config['id_column'],
                })
                for resource, config in MASTER_DATA_CONFIG.items()
            ],
        ]

    def _recent_entries(self, session):
        entries = []
        for resource, config in self._resource_configs():
            records = session.scalars(
                select(config['model'])
                .where(config['model'].deleted.is_(False))
                .order_by(config['model'].created_at.desc(), config['model'].id.asc())
                .limit(5)
            ).all()
            for record in records:
                entries.append({
                    'entity': resource,
                    'label': ENTITY_LABELS[resource],
                    'business_id': str(getattr(record, config['id_column'].key)),
                    'created_at': self._isoformat(record.created_at),
                })
        return sorted(
            entries,
            key=lambda entry: (entry['created_at'], entry['entity'], entry['business_id']),
            reverse=True,
        )[:5]

    @staticmethod
    def _recent_changes(session):
        entities = [config['model'].__tablename__ for config in MASTER_DATA_CONFIG.values()] + ['drivers']
        rows = session.scalars(
            select(AuditLog)
            .where(
                AuditLog.succeeded.is_(True),
                AuditLog.entity.in_(entities),
                AuditLog.action.in_(['update', 'delete', 'restore']),
            )
            .order_by(AuditLog.created_at.desc(), AuditLog.id.asc())
            .limit(5)
        ).all()
        return {
            'status': 'ok',
            'items': [
                {
                    'action': row.action,
                    'entity': row.entity,
                    'business_id': row.business_id,
                    'created_at': SqlAlchemyDashboardRepository._isoformat(row.created_at),
                }
                for row in rows
            ],
        }

    @staticmethod
    def _isoformat(value):
        if isinstance(value, datetime) and value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat() if value else None
