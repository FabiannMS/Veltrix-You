import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { api, getServerUrl, setServerUrl } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface Props { onLogin: (token: string) => void }

export default function LoginPage({ onLogin }: Props) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showServer, setShowServer] = useState(false)
  const [serverInput, setServerInput] = useState(() => getServerUrl())
  const navigate = useNavigate()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    if (showServer) {
      setServerUrl(serverInput)
    }
    try {
      const res = await api.login(password)
      onLogin(res.token)
      navigate('/dashboard')
    } catch {
      setError('Invalid password')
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
                onChange={(e) => setPassword(e.target.value)} autoFocus
                placeholder="Enter password" />
            </div>
            {showServer && (
              <div className="space-y-1.5">
                <Label htmlFor="serverUrl">Backend URL (Android / Termux)</Label>
                <Input
                  id="serverUrl"
                  type="url"
                  value={serverInput}
                  onChange={(e) => setServerInput(e.target.value)}
                  placeholder="http://127.0.0.1:3000"
                />
                <p className="text-[11px] text-muted-foreground">
                  Déjalo vacío en web. En APK usa tu servidor Termux o túnel.
                </p>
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
                {showServer ? 'Ocultar configuración de servidor' : 'Configurar servidor (Android / Termux)'}
              </button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
