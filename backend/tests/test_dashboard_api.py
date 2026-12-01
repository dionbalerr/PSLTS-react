from app import create_app


class FakeDashboardRepository:
    def get_dashboard(self, role):
        return {
            'counts': {
                'drivers': 2,
                'delivery_sites': 1,
                'suppliers': 3,
                'clients': 4,
            },
            'recent_entries': [
                {
                    'entity': 'drivers',
                    'label': 'Driver',
                    'business_id': 'DRV-001',
                    'created_at': '2026-11-30T01:00:00+00:00',
                },
            ],
            'recent_changes': {
                'status': 'ok' if role == 'Admin' else 'unavailable',
                'items': [] if role != 'Admin' else [
                    {
                        'action': 'update',
                        'entity': 'drivers',
                        'business_id': 'DRV-001',
                        'created_at': '2026-11-30T02:00:00+00:00',
                    },
                ],
            },
        }


def test_dashboard_returns_repository_data_without_auth():
    app = create_app(dashboard_repository=FakeDashboardRepository())
    app.config.update(TESTING=True, AUTH_REQUIRED=False)

    response = app.test_client().get('/api/v1/dashboard')

    assert response.status_code == 200
    assert response.json['data']['counts']['drivers'] == 2
    assert response.json['data']['recent_changes'] == {'status': 'unavailable', 'items': []}


def test_dashboard_requires_authentication():
    app = create_app(dashboard_repository=FakeDashboardRepository())
    app.config.update(TESTING=True, AUTH_REQUIRED=True)

    response = app.test_client().get('/api/v1/dashboard')

    assert response.status_code == 401


def test_dashboard_repository_contract_hides_changes_for_editor():
    repository = FakeDashboardRepository()

    assert repository.get_dashboard('Editor')['recent_changes'] == {
        'status': 'unavailable',
        'items': [],
    }
