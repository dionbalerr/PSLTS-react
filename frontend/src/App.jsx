import { useEffect, useRef, useState } from 'react'
import AppLayout from './layouts/AppLayout'
import DriversPage from './components/DriversPage'
import MasterDataPage from './components/master-data/MasterDataPage'
import MetricCard from './components/MetricCard'
import PlaceholderPage from './components/PlaceholderPage'
import RecentEntries from './components/RecentEntries'
import { getDashboard } from './api/dashboardApi'
import './App.css'
import LoginPage from './auth/LoginPage'
import PasswordResetPage from './auth/PasswordResetPage'
import { useAuth } from './auth/AuthContext'

const metricConfig = [
  { key: 'drivers', label: 'DRIVERS', icon: '♙', tone: 'blue' },
  { key: 'delivery_sites', label: 'DELIVERY SITES', icon: '⌖', tone: 'purple' },
  { key: 'suppliers', label: 'SUPPLIERS', icon: '▤', tone: 'green' },
  { key: 'clients', label: 'CLIENTS', icon: '♧', tone: 'orange' },
]

function DashboardPage()
{
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const dashboardRef = useRef(null)
  const controllerRef = useRef(null)
  const requestIdRef = useRef(0)

  async function loadDashboard()
  {
    controllerRef.current?.abort()
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    const controller = new AbortController()
    controllerRef.current = controller
    setRefreshing(true)
    try
    {
      const response = await getDashboard({ signal: controller.signal })
      if (requestId === requestIdRef.current)
      {
        dashboardRef.current = response.data
        setDashboard(response.data)
        setError('')
      }
    }
    catch (requestError)
    {
      if (requestId === requestIdRef.current && requestError.name !== 'AbortError')
      {
        if (requestError.status === 401 || requestError.status === 403)
        {
          dashboardRef.current = null
          setDashboard(null)
          setError('Dashboard access is unavailable. Please sign in again.')
        }
        else
        {
          setError(dashboardRef.current ? 'Could not refresh Dashboard. Showing last loaded data. Try again.' : 'Could not load Dashboard. Try again.')
        }
      }
    }
    finally
    {
      if (requestId === requestIdRef.current)
      {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }

  useEffect(() =>
  {
    let disposed = false
    Promise.resolve().then(() =>
    {
      if (!disposed)
      {
        loadDashboard()
      }
    })

    return () =>
    {
      disposed = true
      controllerRef.current?.abort()
    }
  }, [])

  const metrics = metricConfig.map((metric) => ({
    ...metric,
    value: dashboard?.counts?.[metric.key] ?? '—',
    note: 'Current records',
  }))

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">OPERATIONS OVERVIEW</p>
          <h1>Dashboard</h1>
          <p className="subtitle">Maintain clean, reliable logistics master data.</p>
        </div>
        <button className="filter-button refresh-button dashboard-refresh" type="button" onClick={loadDashboard} disabled={refreshing} aria-busy={refreshing}>
          <span className={refreshing ? 'dashboard-refresh-icon spinning' : 'dashboard-refresh-icon'} aria-hidden="true">↻</span>
          <span>Refresh</span>
        </button>
      </div>

      {dashboard && (
        <section className="metric-grid" aria-label="Master data totals">
          {metrics.map((metric) => <MetricCard key={metric.label} {...metric} />)}
        </section>
      )}

      {error ? <div className="request-error" role="alert">{error}</div> : null}
      {(loading || dashboard) && (
        <section className="dashboard-grid">
          {loading ? <div className="panel table-empty">Loading dashboard...</div> : <RecentEntries entries={dashboard.recent_entries} changes={dashboard.recent_changes} />}
        </section>
      )}
    </>
  )
}

function App()
{
  const { loading, user, signOut } = useAuth()
  const [activePage, setActivePage] = useState('Dashboard')

  if (loading)
  {
    return <main className="auth-page"><p>Loading session...</p></main>
  }
  if (window.location.pathname === '/forgot-password' || window.location.pathname === '/reset-password')
  {
    return <PasswordResetPage />
  }
  if (!user)
  {
    return <LoginPage />
  }

  function renderPage()
  {
    if (activePage === 'Dashboard')
    {
      return <DashboardPage />
    }
    if (activePage === 'Drivers')
    {
      return <DriversPage />
    }
    if (activePage === 'Delivery Sites')
    {
      return <MasterDataPage resource="deliverySites" />
    }
    if (activePage === 'Suppliers')
    {
      return <MasterDataPage resource="suppliers" />
    }
    if (activePage === 'Clients')
    {
      return <MasterDataPage resource="clients" />
    }
    return <PlaceholderPage title={activePage} />
  }

  return (
    <AppLayout activePage={activePage} onNavigate={setActivePage} onLogout={signOut}>
      {renderPage()}
    </AppLayout>
  )
}

export default App
