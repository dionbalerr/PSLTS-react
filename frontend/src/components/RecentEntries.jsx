function formatTime(value)
{
  return new Intl.DateTimeFormat('en-MY', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

const entityLabels = {
  drivers: 'Drivers',
  delivery_sites: 'Delivery sites',
  suppliers: 'Suppliers',
  clients: 'Clients',
}


function RecentEntries({ entries = [], changes = { status: 'unavailable', items: [] } })
{
  const activity = [
    ...entries.map((entry) => ({ ...entry, action: 'add', timestamp: entry.created_at })),
    ...changes.items.map((change) => ({ ...change, timestamp: change.created_at })),
  ].sort((first, second) => Date.parse(second.timestamp) - Date.parse(first.timestamp))

  return (
    <article className="panel recent-panel">
      <div className="panel-heading">
        <div><h2>Recent activity</h2><p>Latest master-data entries and changes</p></div>
      </div>
      <div className="activity-list">
        {activity.length === 0 ? <p className="activity-empty">No recent activity.</p> : activity.map((item) => (
          <div className="activity-row" key={`${item.action}-${item.entity}-${item.business_id}-${item.timestamp}`}>
            <span className="activity-copy">
              <span className="change-title"><span className={`change-badge ${item.action}`}>{item.action.toUpperCase()}</span><strong>{entityLabels[item.entity] || item.entity}</strong></span>
              <span>{item.business_id}</span>
            </span>
            <time>{formatTime(item.timestamp)}</time>
          </div>
        ))}
      </div>
    </article>
  )
}

export default RecentEntries
