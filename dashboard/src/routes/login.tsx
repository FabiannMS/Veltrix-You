import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { api, ApiError, checkServerHealth, getServerUrl, isNativeApp, setServerUrl } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface Props { onLogin: (token: string) => void }

export default function LoginPage({ onLogin }: Props) {
  const native = isNativeApp()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showServer, setShowServer] = useState(() => native)
  const [serverInput, setServerInput] = useState(() => getServerUrl())
  const [testState, setTestState] = useState<'idle' | 'testing' | 'ok' | 'fail'>('idle')
  const [testMessage, setTestMessage] = useState('')
  const navigate = useNavigate()

  async function handleTestConnection() {
    setTestState('testing')
    setTestMessage('')
    const result = await checkServerHealth(serverInput)
    if (result.ok) {
      setServerUrl(result.url)
      setServerInput(result.url)
      setTestState('ok')
      setTestMessage('Conectado al backend de Veltrix')
    } else {
      setTestState('fail')
      setTestMessage(result.error || 'No se pudo conectar al servidor.')
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    if (showServer || native) {
      const saved = setServerUrl(serverInput)
      setServerInput(saved)
      if (native && !saved) {
        setError('Ingresa la URL de tu servidor backend de Veltrix (ej. https://tu-servidor.com).')
        setLoading(false)
        return
      }
    }
    try {
      const res = await api.login(password)
      onLogin(res.token)
      navigate('/', { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError('Invalid password')
      } else if (err instanceof Error && err.message) {
        setError(err.message)
      } else {
        setError('Invalid password')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm border-border/50">
        <CardHeader className="text-center pb-2">
          <div className="flex justify-center mb-4">
            <img src="/veltrix-logo.jpg" alt="Veltrix" className="w-16 h-16 rounded-2xl object-cover shadow-lg ring-1 ring-white/10" />
          </div>
          <CardTitle className="text-xl">Veltrix</CardTitle>
          <p className="text-sm text-muted-foreground mt-1">Enter password to access dashboard</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" value={password}
                onChange={(e) => setPassword(e.target.value)} autoFocus={!native || Boolean(serverInput)}
                placeholder="Enter password" />
            </div>
            {showServer && (
              <div className="space-y-2">
                <Label htmlFor="serverUrl">Backend URL (Android)</Label>
                <Input
                  id="serverUrl"
                  type="url"
                  value={serverInput}
                  onChange={(e) => {
                    setServerInput(e.target.value)
                    setTestState('idle')
                    setTestMessage('')
                  }}
                  placeholder="https://tu-servidor.com"
                />
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-muted-foreground">
                    {native
                      ? 'URL donde corre el backend de Veltrix.'
                      : 'Déjalo vacío en web. En la APK usa la URL de tu servidor.'}
                  </p>
                  <button
                    type="button"
                    onClick={handleTestConnection}
                    disabled={testState === 'testing'}
                    className="text-[11px] font-medium text-primary hover:underline shrink-0 disabled:opacity-50"
                  >
                    {testState === 'testing' ? 'Probando...' : 'Probar'}
                  </button>
                </div>
                {testMessage && (
                  <p className={`text-[11px] ${testState === 'ok' ? 'text-green-500' : 'text-destructive'}`}>
                    {testMessage}
                  </p>
                )}
              </div>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
            <div className="text-center">
              <button
                type="button"
                onClick={() => setShowServer((v) => !v)}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                {showServer ? 'Ocultar configuración de servidor' : 'Configurar servidor (Android)'}
              </button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
