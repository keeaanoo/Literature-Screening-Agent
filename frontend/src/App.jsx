import { useRef, useState } from 'react'
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  FileText,
  Info,
  Loader2,
  RotateCcw,
  Upload,
  UploadCloud,
  XCircle,
} from 'lucide-react'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'

const API_URL = 'http://127.0.0.1:8000'

const presets = {
  relevant: {
    researchTopic: 'Machine learning for fake news detection on social media',
    paperTitle: 'Detecting Fake News on Social Media Using Machine Learning',
    paperAbstract:
      'This study evaluates machine learning methods for identifying fake news shared on social media. We compare text classification models using linguistic features and engagement patterns, and find that supervised models can distinguish misleading stories from reliable reporting with useful accuracy.',
  },
  notRelevant: {
    researchTopic: 'Machine learning for fake news detection on social media',
    paperTitle: 'Optimization of Perovskite Solar Cell Manufacturing',
    paperAbstract:
      'This paper examines manufacturing conditions for perovskite solar cells. We investigate the effects of annealing temperature and deposition speed on power conversion efficiency, device stability, and production yield.',
  },
}

const workflow = [
  {
    title: 'Tentukan topik riset',
    description: 'Masukkan fokus, judul, atau pertanyaan penelitian Anda.',
  },
  {
    title: 'Masukkan paper kandidat',
    description: 'Tempel judul dan abstrak secara manual, atau unggah file PDF.',
  },
  {
    title: 'Tinjau skor relevansi',
    description: 'Lihat keputusan awal dan tingkat kemiripan dengan topik Anda.',
  },
]

function getApiErrorMessage(payload) {
  if (typeof payload?.detail === 'string') {
    return payload.detail
  }

  if (Array.isArray(payload?.detail)) {
    return payload.detail
      .map((item) => item.msg)
      .filter(Boolean)
      .join('. ')
  }

  return 'Permintaan gagal diproses. Silakan coba lagi.'
}

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function App() {
  const [researchTopic, setResearchTopic] = useState('')
  const [paperTitle, setPaperTitle] = useState('')
  const [paperAbstract, setPaperAbstract] = useState('')
  const [file, setFile] = useState(null)
  const [mode, setMode] = useState('text')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const fileInputRef = useRef(null)

  function applyPreset(preset) {
    setResearchTopic(preset.researchTopic)
    setPaperTitle(preset.paperTitle)
    setPaperAbstract(preset.paperAbstract)
    setMode('text')
    setError('')
    setResult(null)
  }

  function resetForm() {
    setResearchTopic('')
    setPaperTitle('')
    setPaperAbstract('')
    setFile(null)
    setMode('text')
    setError('')
    setResult(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setResult(null)

    if (!researchTopic.trim()) {
      setError('Masukkan topik atau judul penelitian Anda.')
      return
    }

    let endpoint
    let requestOptions

    if (mode === 'text') {
      if (!paperTitle.trim() || !paperAbstract.trim()) {
        setError('Lengkapi judul dan abstrak paper referensi.')
        return
      }

      endpoint = `${API_URL}/api/check`
      requestOptions = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          research_topic: researchTopic.trim(),
          paper_title: paperTitle.trim(),
          paper_abstract: paperAbstract.trim(),
        }),
      }
    } else {
      if (!file) {
        setError('Pilih file PDF yang ingin diperiksa.')
        return
      }
      if (!file.name.toLowerCase().endsWith('.pdf')) {
        setError('File yang dipilih harus berformat .pdf.')
        return
      }

      const formData = new FormData()
      formData.append('research_topic', researchTopic.trim())
      formData.append('file', file)
      endpoint = `${API_URL}/api/check-pdf`
      requestOptions = { method: 'POST', body: formData }
    }

    setLoading(true)
    try {
      const response = await fetch(endpoint, requestOptions)
      let payload
      try {
        payload = await response.json()
      } catch {
        throw new Error('Respons backend tidak dapat dibaca.')
      }

      if (!response.ok) {
        throw new Error(getApiErrorMessage(payload))
      }
      if (
        !['RELEVANT', 'NOT RELEVANT'].includes(payload?.verdict) ||
        !Number.isFinite(payload?.confidence) ||
        !Number.isFinite(payload?.raw_score)
      ) {
        throw new Error('Format hasil dari backend tidak valid.')
      }

      setResult(payload)
    } catch (requestError) {
      setError(
        requestError instanceof TypeError
          ? 'Tidak dapat terhubung ke backend. Pastikan server FastAPI berjalan.'
          : requestError instanceof Error
            ? requestError.message
            : 'Permintaan gagal diproses. Silakan coba lagi.',
      )
    } finally {
      setLoading(false)
    }
  }

  const isRelevant = result?.verdict === 'RELEVANT'

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <BookOpenCheck
            aria-hidden="true"
            className="size-5 shrink-0 text-foreground"
            strokeWidth={1.5}
          />
          <span className="text-sm font-medium tracking-tight">
            Literature Screening Agent
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <header className="mb-8 lg:mb-10">
          <h1 className="text-3xl leading-tight font-bold tracking-tight text-foreground sm:text-4xl">
            Periksa Relevansi Paper dengan Topik Riset Anda
          </h1>
          <p className="mt-3 max-w-4xl text-base leading-7 text-muted-foreground">
            Evaluasi kesesuaian judul, abstrak, atau draf PDF paper kandidat
            terhadap fokus penelitian Anda sebagai langkah penyaringan awal.
          </p>
        </header>

        <div className="grid gap-8 lg:grid-cols-[300px_1fr] lg:items-start">
          <aside className="lg:sticky lg:top-8">
            <Accordion multiple
              defaultValue={['workflow']}
              className="rounded-lg border border-border bg-card px-5 shadow-sm"
            >
              <AccordionItem value="workflow">
                <AccordionTrigger>Alur pemeriksaan</AccordionTrigger>
                <AccordionContent>
                  <ol className="space-y-4">
                    {workflow.map((step, index) => (
                      <li key={step.title} className="flex gap-3">
                        <span
                          aria-hidden="true"
                          className="w-5 shrink-0 pt-0.5 font-mono text-xs text-muted-foreground"
                        >
                          {index + 1}
                        </span>
                        <div className="space-y-1">
                          <p className="text-sm font-medium">{step.title}</p>
                          <p className="text-sm leading-5 text-muted-foreground">
                            {step.description}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="rules" className="border-b-0">
                <AccordionTrigger>Kriteria keputusan</AccordionTrigger>
                <AccordionContent>
                  <p className="text-sm leading-6 text-muted-foreground">
                    Paper dengan skor 50% ke atas dikategorikan relevan. Gunakan
                    hasil ini sebagai panduan awal, bukan pengganti tinjauan
                    akademik menyeluruh.
                  </p>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </aside>

          <section className="space-y-6">
          <Card className="border-border bg-card shadow-sm">
            <CardHeader className="gap-1.5 border-b border-border px-6 pb-5">
              <CardTitle className="text-lg font-medium">
                Formulir Pemeriksaan
              </CardTitle>
              <CardDescription>
                Masukkan topik riset Anda, lalu pilih metode input paper kandidat.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <form noValidate onSubmit={handleSubmit} className="space-y-6">
                <section className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      1
                    </span>
                    <Label htmlFor="research-topic">
                      Topik atau Judul Penelitian
                    </Label>
                  </div>
                  <Input
                    id="research-topic"
                    className="h-11 bg-card"
                    value={researchTopic}
                    onChange={(event) => setResearchTopic(event.target.value)}
                    placeholder="Contoh: Deteksi berita palsu di media sosial menggunakan machine learning"
                    required
                  />
                </section>

                <Separator />

                <section className="space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      2
                    </span>
                    <h2 className="text-sm font-medium">Paper Kandidat</h2>
                  </div>

                  <Tabs value={mode} onValueChange={setMode}>
                    <TabsList className="grid h-11 w-full grid-cols-2 items-stretch rounded-lg bg-muted p-1">
                      <TabsTrigger
                        value="text"
                        className="gap-2 rounded-md text-sm"
                      >
                        <FileText
                          aria-hidden="true"
                          className="size-4"
                          strokeWidth={1.5}
                        />
                        Teks Manual
                      </TabsTrigger>
                      <TabsTrigger
                        value="pdf"
                        className="gap-2 rounded-md text-sm"
                      >
                        <Upload
                          aria-hidden="true"
                          className="size-4"
                          strokeWidth={1.5}
                        />
                        Unggah PDF
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="text" className="mt-5 space-y-4">
                      {/* <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-3">
                        <p className="text-sm text-muted-foreground">
                          Isi formulir dengan contoh
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="bg-card"
                            onClick={() => applyPreset(presets.relevant)}
                          >
                            Contoh Relevan
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="bg-card"
                            onClick={() => applyPreset(presets.notRelevant)}
                          >
                            Contoh Tidak Relevan
                          </Button>
                        </div>
                      </div> */}

                      <div className="space-y-2">
                        <Label htmlFor="paper-title">
                          Judul Paper
                        </Label>
                        <Input
                          id="paper-title"
                          className="h-11 bg-card"
                          value={paperTitle}
                          onChange={(event) => setPaperTitle(event.target.value)}
                          placeholder="Masukkan judul lengkap paper kandidat"
                          required
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="paper-abstract">
                          Abstrak Paper
                        </Label>
                        <Textarea
                          id="paper-abstract"
                          rows={5}
                          className="min-h-32 resize-y bg-card leading-6"
                          value={paperAbstract}
                          onChange={(event) =>
                            setPaperAbstract(event.target.value)
                          }
                          placeholder="Tempelkan abstrak paper di sini..."
                          required
                        />
                      </div>
                    </TabsContent>

                    <TabsContent value="pdf" className="mt-5 space-y-3">
                      <div className="space-y-2">
                        <Label htmlFor="paper-file">File Paper (PDF)</Label>
                        <div className="relative">
                          <Input
                            ref={fileInputRef}
                            id="paper-file"
                            type="file"
                            accept=".pdf"
                            className="peer sr-only"
                            onChange={(event) =>
                              setFile(event.target.files?.[0] ?? null)
                            }
                            required
                          />
                          <Label
                            htmlFor="paper-file"
                            className="flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/40 px-5 py-6 text-center transition-colors hover:bg-muted/70 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2"
                          >
                            <UploadCloud
                              aria-hidden="true"
                              className="mb-3 size-5 text-muted-foreground"
                              strokeWidth={1.5}
                            />
                            <span className="max-w-full break-all text-sm font-medium">
                              {file ? file.name : 'Klik untuk memilih file PDF'}
                            </span>
                            <span className="mt-1 text-sm text-muted-foreground">
                              {file
                                ? `${formatFileSize(file.size)} · PDF`
                                : 'Maksimal 1 file · Format .pdf'}
                            </span>
                          </Label>
                        </div>
                        <p className="flex items-start gap-2 text-sm leading-5 text-muted-foreground">
                          <Info
                            aria-hidden="true"
                            className="mt-0.5 size-4 shrink-0"
                            strokeWidth={1.5}
                          />
                          Sistem mengekstrak hingga 2.000 karakter dari halaman
                          pertama. PDF hasil pindaian gambar belum didukung.
                        </p>
                      </div>
                    </TabsContent>
                  </Tabs>
                </section>

                {error && (
                  <Alert
                    variant="destructive"
                    className="border-red-200 bg-red-50 text-red-700 shadow-sm"
                  >
                    <AlertCircle
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={1.5}
                    />
                    <AlertTitle  className="text-red-700">Gagal memeriksa paper</AlertTitle>
                    <AlertDescription className="text-red-700">
                      {error}
                    </AlertDescription>
                  </Alert>
                )}

                <div className="space-y-3 pt-1">
                  <Button
                    type="submit"
                    className="h-11 w-full rounded-lg text-sm font-medium"
                    disabled={loading}
                  >
                    {loading ? (
                      <>
                        <Loader2
                          aria-hidden="true"
                          className="size-4 animate-spin"
                          strokeWidth={1.5}
                        />
                        Menganalisis Relevansi...
                      </>
                    ) : (
                      <>
                        {mode === 'pdf' ? (
                          <Upload
                            aria-hidden="true"
                            className="size-4"
                            strokeWidth={1.5}
                          />
                        ) : (
                          <FileText
                            aria-hidden="true"
                            className="size-4"
                            strokeWidth={1.5}
                          />
                        )}
                        Cek Relevansi Paper
                      </>
                    )}
                  </Button>
                  <p className="text-center text-xs leading-5 text-muted-foreground">
                    Hasil ini bersifat sebagai penyaring awal. Tetap lakukan
                    peninjauan mendalam sebelum mengambil keputusan.
                  </p>
                </div>
              </form>
            </CardContent>
          </Card>

          {result && (
            <Card
              aria-live="polite"
              className="gap-0 border-border bg-card shadow-sm"
            >
              <CardHeader className="flex flex-col gap-4 border-b border-border px-6 pb-5 pt-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
                      isRelevant
                        ? 'bg-emerald-600/10 text-emerald-700'
                        : 'bg-destructive/10 text-destructive'
                    }`}
                  >
                    {isRelevant ? (
                      <CheckCircle2 className="size-5" strokeWidth={1.75} />
                    ) : (
                      <XCircle className="size-5" strokeWidth={1.75} />
                    )}
                  </span>
                  <div className="space-y-1">
                    <CardTitle className="text-base font-medium">
                      Hasil Screening
                    </CardTitle>
                    <CardDescription>
                      Evaluasi awal berdasarkan kemiripan semantik dengan topik riset.
                    </CardDescription>
                  </div>
                </div>
                <Badge
                  variant={isRelevant ? 'default' : 'destructive'}
                  className={`w-fit rounded-full px-3 py-1 ${
                    isRelevant
                      ? 'bg-emerald-700 text-white hover:bg-emerald-700'
                      : ''
                  }`}
                >
                  {result.verdict}
                </Badge>
              </CardHeader>

              <CardContent className="space-y-5 px-5 py-5 sm:px-6">
                <div className="grid gap-4 rounded-lg border border-border bg-muted/30 p-4 sm:grid-cols-[1fr_auto] sm:items-end sm:p-5">
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Skor Relevansi
                    </p>
                    <p className="mt-2 text-5xl leading-none font-medium tracking-tight tabular-nums">
                      {result.confidence.toFixed(2)}
                      <span className="ml-1 text-2xl font-normal text-muted-foreground">
                        %
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-border pt-3 sm:block sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
                    <p className="text-sm text-muted-foreground">
                      Skor Model
                    </p>
                    <p className="font-mono text-sm font-medium tabular-nums sm:mt-1.5">
                      {result.raw_score.toFixed(4)}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="relative">
                    <Progress
                      value={Math.min(100, Math.max(0, result.confidence))}
                      aria-label="Skor relevansi"
                      className={`h-2.5 [&_[data-slot=progress-track]]:h-2.5 ${
                        isRelevant
                          ? '[&_[data-slot=progress-indicator]]:bg-emerald-600'
                          : '[&_[data-slot=progress-indicator]]:bg-destructive'
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-y-1 left-1/2 z-10 w-px bg-foreground/50"
                    />
                  </div>
                  <div className="grid grid-cols-3 text-xs tabular-nums text-muted-foreground">
                    <span>0%</span>
                    <span className="text-center">Ambang 50%</span>
                    <span className="text-right">100%</span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 rounded-lg bg-muted/40 px-3.5 py-3 text-sm leading-6 text-muted-foreground">
                  <Info
                    aria-hidden="true"
                    className="mt-1 size-4 shrink-0 text-foreground"
                    strokeWidth={1.75}
                  />
                  <p>
                    {isRelevant
                      ? 'Skor mencapai ambang batas (≥50%). Paper ini relevan dan layak ditinjau lebih lanjut.'
                      : 'Skor berada di bawah ambang batas (<50%). Paper ini kemungkinan kurang sesuai dengan fokus riset Anda.'}
                  </p>
                </div>
              </CardContent>

              <CardFooter className="flex-col items-start justify-between gap-4 border-t border-border bg-transparent px-5 py-4 sm:flex-row sm:items-center sm:px-6">
                <p className="max-w-xl text-sm leading-5 text-muted-foreground">
                  Gunakan hasil sebagai penyaring awal, bukan pengganti
                  evaluasi isi paper secara menyeluruh.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full shrink-0 bg-card sm:w-auto"
                  onClick={resetForm}
                >
                  <RotateCcw
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.5}
                  />
                  Periksa Paper Lain
                </Button>
              </CardFooter>
            </Card>
          )}
        </section>

        {/* <footer className="col-span-full flex flex-col justify-between gap-2 border-t border-border pt-4 text-sm text-muted-foreground sm:flex-row">
          <span>NLP Literature Screening Agent</span>
          <span>Penyaringan awal untuk tinjauan pustaka</span>
        </footer> */}
        </div>
      </main>
    </div>
  )
}

export default App
