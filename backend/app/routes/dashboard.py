from flask import Blueprint, current_app, g, jsonify
from sqlalchemy.exc import SQLAlchemyError


dashboard_bp = Blueprint('dashboard', __name__)


@dashboard_bp.get('')
def get_dashboard():
    repository = current_app.extensions.get('dashboard_repository')
    if repository is None:
        return jsonify(error={
            'code': 'dashboard_unavailable',
            'message': 'Dashboard data is unavailable.',
        }), 503
    role = getattr(getattr(g, 'current_user', None), 'role', None)
    try:
        data = repository.get_dashboard(role)
    except SQLAlchemyError:
        return jsonify(error={
            'code': 'dashboard_unavailable',
            'message': 'Dashboard data is unavailable.',
        }), 503
    return jsonify(data=data), 200
