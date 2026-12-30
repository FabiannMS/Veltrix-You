import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Download, Smartphone, ArrowRight, Check, Info } from 'lucide-react'

const APK_PATH = import.meta.env.VITE_APK_URL || '/veltrix.apk'

const FEATURES = [
  {
    index: '01',
    title: 'Respuestas en tiempo real',
    description:
      'Conversa con streaming token a token y cambia entre OpenAI, Anthropic, Google Gemini, Groq y OpenRouter desde una sola interfaz.',
    wide: true,
  },
  {
    index: '02',
    title: 'Imágenes y archivos',
    description:
      'Adjunta fotos, PDF o documentos directamente desde tu teléfono para analizarlos con modelos compatibles con visión.',
    wide: false,
  },
  {
    index: '03',
    title: 'Personalidad y habilidades',
    description:
      'Ajusta el prompt del sistema, temperatura y longitud de respuesta. Activa skills como búsqueda web con DuckDuckGo o revisión de código.',
    wide: false,
  },
  {
    index: '04',
    title: 'Historial y control total',
    description:
      'Tus conversaciones, claves API y sesiones permanecen en tu propia instancia con contraseñas protegidas mediante bcrypt.',
    wide: true,
  },
]

const PROVIDERS = [
  { name: 'OpenRouter', model: 'openai/gpt-4o' },
  { name: 'OpenAI', model: 'gpt-4o' },
  { name: 'Anthropic', model: 'claude-3-5-sonnet' },
  { name: 'Google Gemini', model: 'gemini-2.0-flash' },
  { name: 'Groq', model: 'llama-3.3-70b-versatile' },
]

const INSTALL_STEPS = [
  {
    step: '01',
    title: 'Descarga el archivo APK',
    description: 'Pulsa el botón de descarga para guardar veltrix.apk en tu dispositivo Android.',
  },
  {
    step: '02',
    title: 'Permite la instalación',
    description: 'Si Android solicita permiso, activa la opción de instalar aplicaciones desde esta fuente en los ajustes.',
  },
  {
    step: '03',
    title: 'Abre Veltrix y conéctate',
    description: 'Inicia sesión en tu panel, elige tu proveedor de IA favorito y empieza a conversar.',
  },
]

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  const mb = bytes / (1024 * 1024)
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`
}

export default function DownloadPage() {
  const [apkAvailable, setApkAvailable] = useState<boolean | null>(null)
  const [apkSize, setApkSize] = useState<string>('')
  const [showNotice, setShowNotice] = useState(false)
  const [logoFailed, setLogoFailed] = useState(false)

  useEffect(() => {
    let active = true
    const isExternal = /^https?:\/\//i.test(APK_PATH)
    if (isExternal) {
      setApkAvailable(true)
      return
    }
    fetch(APK_PATH, { method: 'HEAD' })
      .then((res) => {
        if (!active) return
        const contentType = res.headers.get('content-type') || ''
        const isHtmlFallback = contentType.includes('text/html')
        if (res.ok && !isHtmlFallback) {
          setApkAvailable(true)
          const len = Number(res.headers.get('content-length') || 0)
          if (len > 0) setApkSize(formatBytes(len))
        } else {
          setApkAvailable(false)
        }
      })
      .catch(() => {
        if (active) setApkAvailable(false)
      })
    return () => {
      active = false
    }
  }, [])

  function handleDownloadClick() {
    if (apkAvailable) {
      const link = document.createElement('a')
      link.href = APK_PATH
      link.download = 'Veltrix.apk'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      return
    }
    setShowNotice(true)
  }

  return (
    <div
      className="min-h-screen bg-[#0e0e13] text-[#f2f2f7]"
      style={{ fontFamily: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif' }}
    >
      {/* Top Bar — 3 zones, single line */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#0e0e13]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
          <Link
            to="/download"
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            Veltrix
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#a1a1aa]">
            <a
              href="#funciones"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Funciones
            </a>
            <a
              href="#proveedores"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Proveedores
            </a>
            <a
              href="#instalacion"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Instalación
            </a>
            <Link
              to="/login"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Panel web
            </Link>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownloadClick}
              className="inline-flex items-center gap-2 rounded-lg bg-[#6366f1] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#5558e6] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366f1] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0e0e13]"
            >
              <Download size={14} />
              Descargar APK
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="border-b border-white/[0.06]">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-stretch gap-12 px-6 py-16 lg:grid-cols-12 lg:py-24">
            <div className="flex flex-col justify-center lg:col-span-7">
              <div className="mb-5 flex flex-wrap items-center gap-2 text-xs font-medium text-[#9ca3af]">
                <span>Android APK</span>
                <span aria-hidden="true">·</span>
                <span>Multi-proveedor</span>
                <span aria-hidden="true">·</span>
                <span>Código abierto</span>
              </div>

              <h1
                className="max-w-xl font-bold tracking-tight text-white"
                style={{ fontSize: 'clamp(2.35rem, 4.5vw, 3.75rem)', lineHeight: 1.08, textWrap: 'balance' }}
              >
                Descarga Veltrix para Android
              </h1>

              <p className="mt-5 max-w-lg text-base leading-relaxed text-[#a1a1aa]">
                Chatea con OpenAI, Anthropic, Google Gemini, Groq y OpenRouter desde una sola aplicación móvil rápida, limpia y conectada a tu propia instancia.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handleDownloadClick}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-[#6366f1] px-7 py-3 text-sm font-semibold text-white transition-all hover:bg-[#5558e6] active:scale-[0.99] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366f1] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0e0e13]"
                >
                  <Download size={18} />
                  Descargar Veltrix APK
                </button>

                <Link
                  to="/chat"
                  className="inline-flex min-h-[48px] items-center gap-1.5 px-3 text-sm font-medium text-[#d4d4d8] transition-colors hover:text-white whitespace-nowrap shrink-0"
                >
                  Abrir versión web
                  <ArrowRight size={15} />
                </Link>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-[#71717a] tabular-nums">
                <span>Versión 1.0.0</span>
                <span aria-hidden="true">·</span>
                <span>Android 8.0 o superior</span>
                {apkSize && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{apkSize}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Licencia MIT</span>
              </div>

              {showNotice && (
                <div
                  role="status"
                  className="mt-6 flex max-w-lg items-start gap-3 rounded-xl border border-[#6366f1]/30 bg-[#6366f1]/10 p-4 text-sm text-[#e0e7ff]"
                >
                  <Info size={18} className="mt-0.5 shrink-0 text-[#818cf8]" />
                  <div className="space-y-1">
                    <p className="font-semibold text-white">Archivo APK pendiente de subir</p>
                    <p className="text-xs leading-relaxed text-[#c7d2fe]">
                      Este repositorio aún no incluye un archivo <span className="font-mono">veltrix.apk</span> compilado. Coloca tu APK en <span className="font-mono">dashboard/public/veltrix.apk</span> o define la variable <span className="font-mono">VITE_APK_URL</span> para activar la descarga directa.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Hero Visual Showcase */}
            <div className="flex items-center justify-center lg:col-span-5">
              <div className="relative flex w-full max-w-[360px] flex-col items-center justify-center overflow-hidden rounded-3xl border border-white/[0.08] bg-[#14141b] p-8">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-20 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-[#6366f1]/20 blur-3xl"
                />
                <div className="relative flex flex-col items-center text-center">
                  {logoFailed ? (
                    <div className="flex h-36 w-36 items-center justify-center rounded-3xl bg-[#1c1c26] text-5xl font-bold text-[#818cf8]">
                      V
                    </div>
                  ) : (
                    <img
                      src="/veltrix-logo.jpg"
                      alt="Logo de Veltrix"
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="h-36 w-36 rounded-3xl object-cover shadow-2xl ring-1 ring-white/10"
                    />
                  )}
                  <h2 className="mt-6 text-2xl font-bold tracking-tight text-white">Veltrix</h2>
                  <p className="mt-1.5 text-sm text-[#9ca3af]">Cliente oficial para Android</p>

                  <div className="mt-7 w-full space-y-2.5 border-t border-white/[0.07] pt-6 text-left text-xs text-[#a1a1aa]">
                    <div className="flex items-center justify-between">
                      <span>Formato</span>
                      <span className="font-mono text-[#e4e4e7]">APK universal</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Compatibilidad</span>
                      <span className="font-mono text-[#e4e4e7] tabular-nums">Android 8.0+</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Proveedores</span>
                      <span className="font-mono text-[#e4e4e7] tabular-nums">5 incluidos</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Estado del archivo</span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#e4e4e7]">
                        {apkAvailable ? (
                          <>
                            <Check size={13} className="text-[#32d74b]" />
                            Listo para descargar
                          </>
                        ) : (
                          <>
                            <Smartphone size={13} className="text-[#a1a1aa]" />
                            Pendiente de APK
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Bento */}
        <section id="funciones" className="border-b border-white/[0.06] py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Todo lo que incluye la app
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#a1a1aa]">
                Diseñada para conectar tus modelos de IA favoritos en un solo lugar, sin depender de aplicaciones separadas.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
              {FEATURES.map((feat) => (
                <article
                  key={feat.index}
                  className={`rounded-2xl border border-white/[0.08] bg-[#14141b] p-7 transition-colors hover:border-white/[0.14] ${
                    feat.wide ? 'md:col-span-2' : 'md:col-span-1'
                  }`}
                >
                  <p className="text-xs font-semibold text-[#818cf8] tabular-nums">{feat.index}.</p>
                  <h3 className="mt-3 text-lg font-semibold text-white">{feat.title}</h3>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#a1a1aa]">
                    {feat.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Supported Providers */}
        <section id="proveedores" className="border-b border-white/[0.06] py-16">
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="text-xl font-bold tracking-tight text-white">
              Proveedores compatibles
            </h2>
            <div className="mt-6 grid grid-cols-1 divide-y divide-white/[0.07] border-y border-white/[0.07] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
              {PROVIDERS.map((p) => (
                <div key={p.name} className="px-4 py-5 first:sm:pl-0 last:sm:pr-0">
                  <p className="text-sm font-semibold text-white">{p.name}</p>
                  <p className="mt-1 font-mono text-xs text-[#71717a]">{p.model}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Installation Steps */}
        <section id="instalacion" className="py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
              <div className="max-w-lg">
                <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Cómo instalar Veltrix
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#a1a1aa]">
                  La instalación toma menos de un minuto en cualquier dispositivo Android compatible.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadClick}
                className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-xl bg-[#6366f1] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#5558e6] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366f1] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0e0e13]"
              >
                <Download size={16} />
                Descargar APK
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {INSTALL_STEPS.map((item) => (
                <div key={item.step} className="border-t border-white/[0.1] pt-5">
                  <p className="font-mono text-xs text-[#818cf8] tabular-nums">{item.step}</p>
                  <h3 className="mt-2 text-base font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#a1a1aa]">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/[0.07] py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <img
              src="/veltrix-logo.jpg"
              alt=""
              className="h-6 w-6 rounded-md object-cover ring-1 ring-white/10"
            />
            <span className="text-sm font-semibold text-white">Veltrix</span>
            <span className="text-xs text-[#71717a]">· Licencia MIT</span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#9ca3af]">
            <a href="#funciones" className="hover:text-white transition-colors">Funciones</a>
            <a href="#instalacion" className="hover:text-white transition-colors">Instalación</a>
            <Link to="/chat" className="hover:text-white transition-colors">Chat web</Link>
            <Link to="/login" className="hover:text-white transition-colors">Panel web</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
