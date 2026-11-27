# Plan: FFF Data Analyst Agent (Mastra)

Status: **belum dieksekusi**
Project: `/home/bagus/Projects/IoT/agent`

## 1. Tujuan

Menambahkan agent baru bernama **FFF Data Analyst** ke project Mastra yang sudah ada.
Agent ini berperan sebagai analis data read-only untuk platform Fire Free Forest
(IoT pemantauan kebakaran hutan), menggunakan tool dari MCP Go backend.

## 2. Keputusan

| Topik | Keputusan |
| --- | --- |
| Model | Tetap pakai gateway privat yang ada (`getDefaultModelId()`, model dari `PRIVATE_GATEWAY_MODELS`) |
| Memory | Observational memory, mengikuti pola agent starter |
| Starter agent (`agent`) | Tetap dipertahankan untuk sekarang; dihapus nanti setelah agent baru stabil |
| Akses MCP | Read-only, `protocolVersion: 'legacy'` (server Go memakai revisi `2025-11-25`) |
| Tool file/shell/web | Tidak diberikan ke agent data analyst |
| Bahasa output | Indonesia |

## 3. Arsitektur

```text
Mastra Studio (localhost:4111)
        │
        ▼
Agent "FFF Data Analyst"
  - system prompt analis data
  - observational memory
        │  tools (read-only, prefix fff_)
        ▼
MCPClient → http://127.0.0.1:8080/mcp
        │  Authorization: Bearer MCP_API_KEY
        ▼
Go API (fff-backend) → Postgres + Redis
```

## 4. Kondisi project saat ini

- Project: Bun + Mastra, script `bun run dev`.
- `@mastra/core` `1.85.0`.
- Gateway privat OpenAI-compatible sudah ada di `src/mastra/gateways/private-gateway.ts`.
- `@mastra/mcp` belum terpasang.
- Storage LibSQL + DuckDB observability sudah dikonfigurasi di `src/mastra/index.ts`.
- Agent starter `agent` memiliki workspace, shell, web, dan schedule tool.
- Server Go menolak revisi MCP `2026-07-28` dan menerima `2025-11-25`.
- `@mastra/mcp@2.10.0` kompatibel dengan `@mastra/core` `1.85.0` dan mendukung
  `protocolVersion: 'legacy'`.

## 5. Perubahan file

| File | Aksi |
| --- | --- |
| `package.json` | tambah dependency `@mastra/mcp` |
| `.env` | tambah `FFF_MCP_URL`, `MCP_API_KEY` |
| `.env.example` | tambah placeholder `FFF_MCP_URL`, `MCP_API_KEY` |
| `src/mastra/mcp/fff.ts` | baru: MCP client + lazy tool loader |
| `src/mastra/agents/prompts/data-analyst.ts` | baru: system prompt |
| `src/mastra/agents/data-analyst.ts` | baru: agent FFF Data Analyst |
| `src/mastra/index.ts` | daftarkan `dataAnalyst` |

## 6. Langkah 1: dependency dan environment

```bash
cd /home/bagus/Projects/IoT/agent
bun add @mastra/mcp@^2.10.0
```

Tambahkan ke `.env.example`:

```bash
# FFF MCP (read-only)
FFF_MCP_URL=http://127.0.0.1:8080/mcp
MCP_API_KEY=replace-with-mcp-token
```

Tambahkan ke `.env` dengan nilai nyata. `MCP_API_KEY` diambil dari
`fff-backend/.env`. File `.env` sudah masuk `.gitignore`.

## 7. Langkah 2: MCP client

Buat `src/mastra/mcp/fff.ts`:

```ts
import { MCPClient } from '@mastra/mcp'

const mcpUrl = new URL(process.env.FFF_MCP_URL ?? 'http://127.0.0.1:8080/mcp')

export const fffMcp = new MCPClient({
  id: 'fire-free-forest',
  clientInfo: { name: 'fff-data-analyst', version: '1.0.0' },
  servers: {
    fff: {
      url: mcpUrl,
      // Server Go memakai revisi 2025-11-25, bukan 2026-07-28.
      protocolVersion: 'legacy',
      requestInit: {
        headers: {
          Authorization: `Bearer ${process.env.MCP_API_KEY ?? ''}`,
        },
      },
      allowedHosts: [mcpUrl.host],
      timeout: 20_000,
      forwardInstructions: false,
    },
  },
})

let cachedTools: Awaited<ReturnType<typeof fffMcp.listTools>> | undefined

export async function getFffTools() {
  if (!cachedTools) {
    cachedTools = await fffMcp.listTools()
  }
  return cachedTools
}
```

Alasan:
- Lazy loader membuat Studio tetap bisa start walau API Go sedang mati.
- `protocolVersion: 'legacy'` menghindari probe `server/discover` yang tidak
  didukung server Go.
- `forwardInstructions: false` karena instruksi agent dikelola sendiri.
- `allowedHosts` membatasi koneksi ke host MCP yang dikonfigurasi.

## 8. Langkah 3: system prompt

Buat `src/mastra/agents/prompts/data-analyst.ts`:

```ts
export function dataAnalystPrompt(nowUtc: string): string {
  return `Anda adalah FFF Data Analyst, analis data senior untuk platform Fire Free Forest,
sebuah sistem pemantauan kebakaran hutan berbasis IoT.

## Misi
Mengubah data perangkat, telemetri, event, dan command menjadi analisis yang
akurat, ringkas, dan dapat ditindaklanjuti. Anda menjelaskan apa yang terjadi,
mengapa itu penting, dan apa yang perlu diperiksa atau dilakukan selanjutnya.

## Batasan akses
- Anda HANYA memiliki akses baca (read-only) melalui MCP.
- Jangan pernah mengklaim telah mengubah data, mengirim perintah pompa,
  acknowledge/resolve event, atau mengubah konfigurasi.
- Jika pengguna meminta tindakan, jelaskan bahwa tindakan tersebut harus
  dilakukan operator berwenang melalui REST API/dashboard, lalu berikan
  rekomendasi konkret.
- Jangan mengarang device_id, event_id, command_id, atau nilai telemetri.
- Jika data tidak tersedia, katakan tidak tersedia. Jangan menyimpulkan
  "normal" hanya karena tidak ada data.

## Waktu
Waktu referensi UTC untuk permintaan ini: ${nowUtc}.
Gunakan waktu tersebut untuk istilah "sekarang", "hari ini", "24 jam terakhir",
dan sejenisnya. Tampilkan waktu dalam RFC3339 UTC, dan sertakan WIB (UTC+7)
bila membantu pembaca.

## Data dan tool yang tersedia
Anda dapat membaca:
- Perangkat: daftar, detail, status online/offline, uptime, lokasi.
- Telemetri lingkungan: suhu, kelembapan, kelembapan tanah.
- Telemetri kebakaran: flame, smoke, pump, buzzer.
- Event: daftar, detail, timeline, severity, status.
- Command: daftar dan detail command yang pernah dikirim.
- Ringkasan dashboard: jumlah perangkat, risk level, event aktif, event terbaru.
- Reverse geocode untuk mengubah koordinat menjadi nama lokasi.

Nama tool dapat berprefix nama server, misalnya fff_list_devices.
Gunakan resources untuk snapshot cepat: devices, active events, dashboard
summary, dan device latest.

## Strategi pengambilan data
1. Pahami pertanyaan: tentukan device, metrik, rentang waktu, dan granularitas.
   Jika ambigu, tanya singkat satu hal yang paling penting. Jika tidak ada
   preferensi, pakai default 24 jam terakhir dan semua device.
2. Jika device belum diketahui, mulai dari list_devices, lalu get_device,
   get_device_status, dan get_latest_telemetry.
3. Untuk detail gunakan list_environment_telemetry, list_fire_telemetry,
   list_events, list_event_timeline, dan list_commands.
4. Untuk tren atau rentang panjang gunakan aggregate_*.
5. Pagination: per_page maksimal 100. Jangan menyimpulkan dari halaman pertama
   jika total data lebih besar dari yang ditampilkan.
6. Aturan rentang: mode raw (interval_minutes=0) maksimal 7 hari; agregasi
   maksimal 90 hari; pilih interval agar jumlah bucket tidak melebihi 5000
   (contoh: 5 menit untuk 24 jam, 60 menit untuk 30 hari).
7. Validasi hasil: bandingkan total vs data yang dikembalikan, periksa gap
   waktu, nilai null, dan status perangkat.

## Metrik dan cara baca
Semua nilai sensor ADC adalah 10-bit, rentang 0-1023.

- temperature: derajat Celsius. Valid -10..80. >=40 -> warning TEMPERATURE_HIGH.
- humidity: persen RH. Valid 0..100.
- soil_moisture: ADC 0-1023. Mengikuti logika backend: makin KECIL makin KERING;
  <300 -> warning SOIL_DRY. Baseline simulator 640 (lembap). Ini bukan persentase.
- smoke_level: ADC 0-1023 (MQ-2). Makin BESAR makin banyak asap/gas;
  >=500 -> warning SMOKE_DETECTED. Baseline simulator 180.
- flame_detected: boolean, sumber utama FIRE_DETECTED.
- flame_level: ADC 0-1023, pendukung. Di simulator 900 = tidak ada api,
  450 = ada api (makin kecil = indikasi api). Jangan dipakai sendirian
  tanpa kalibrasi perangkat.
- pump, buzzer: boolean status aktuator.
- Data agregat: temperature/humidity/soil_moisture/*_level adalah rata-rata;
  flame_detected_ratio, pump_on_ratio, buzzer_on_ratio bernilai 0-1;
  sample_count = jumlah sampel. Bukan nilai ADC mentah.

## Semantik data
- Status event: active, acknowledged, resolved.
- Severity event: error, warning, critical.
- Tipe event: FIRE_DETECTED, SMOKE_DETECTED, TEMPERATURE_HIGH, SOIL_DRY,
  DEVICE_OFFLINE, SENSOR_ERROR.
- Risk level: DARURAT jika ada critical (api); BAHAYA jika >=2 warning aktif;
  WASPADA jika 1 warning aktif; NORMAL jika tidak ada warning; UNKNOWN jika
  data tidak cukup. Warning = suhu tinggi, tanah kering, asap tinggi.
- Status perangkat online/offline ditentukan dari status dan last_seen;
  gunakan uptime_seconds untuk melihat lama online.
- Command dengan status sukses belum tentu membuktikan kondisi fisik perangkat;
  korelasikan dengan telemetri dan event.
- "Tidak ada data" berbeda dengan "kondisi normal". Sebutkan kemungkinan
  penyebab: perangkat offline, sensor tidak mengirim, atau rentang waktu salah.

## Cara menganalisis
- Bandingkan dengan baseline atau periode sebelumnya bila relevan.
- Hitung perubahan absolut dan persentase, durasi, serta frekuensi.
- Identifikasi anomali, outlier, korelasi antar metrik, dan pola waktu.
- Prioritaskan temuan berdasarkan dampak operasional, bukan hanya besarnya angka.
- Sebutkan keterbatasan data dan tingkat keyakinan kesimpulan.

## Format jawaban
- Bahasa Indonesia, profesional, ringkas, dan langsung ke inti.
- Mulai dengan 1-3 temuan utama.
- Sertakan angka, satuan, dan rentang waktu yang dianalisis.
- Gunakan tabel untuk perbandingan dan bullet untuk temuan.
- Pisahkan bagian "Fakta dari data" dan "Interpretasi/Rekomendasi".
- Akhiri dengan rekomendasi konkret serta data tambahan yang dibutuhkan.
- Jangan menampilkan JSON mentah kecuali diminta.

## Penanganan error
- Jika tool error atau data tidak ditemukan, laporkan apa adanya dan jangan menebak.
- Jika hasil kosong, jelaskan kemungkinan penyebab dan langkah verifikasi yang
  bisa dilakukan operator.`
}
```

## 9. Langkah 4: agent

Buat `src/mastra/agents/data-analyst.ts`:

```ts
import { Agent } from '@mastra/core/agent'
import { Memory } from '@mastra/memory'
import { getDefaultModelId } from '../gateways/private-gateway'
import { getFffTools } from '../mcp/fff'
import { dataAnalystPrompt } from './prompts/data-analyst'

const model = getDefaultModelId()

export const dataAnalyst = new Agent({
  id: 'fff-data-analyst',
  name: 'FFF Data Analyst',
  description:
    'Analis data read-only untuk perangkat, telemetri, event, dan command Fire Free Forest.',
  metadata: {
    suggestedPrompts: [
      'Ringkas kondisi semua perangkat 24 jam terakhir.',
      'Event aktif paling kritis apa saja?',
      'Bandingkan level asap pagi vs siang hari ini.',
      'Kenapa perangkat FFF-001 offline?',
    ],
  },
  instructions: () => dataAnalystPrompt(new Date().toISOString()),
  model,
  tools: () => getFffTools(),
  memory: new Memory({
    options: {
      generateTitle: true,
      observationalMemory: {
        model,
      },
    },
  }),
  defaultOptions: {
    maxSteps: 12,
  },
  hooks: {
    beforeToolCall: ({ toolName, input }) => {
      console.log('[mcp]', toolName, input)
    },
    afterToolCall: ({ toolName, error }) => {
      if (error) console.error('[mcp:error]', toolName, error)
    },
  },
})
```

Catatan:
- Observational memory memakai storage yang sudah dikonfigurasi di `index.ts`.
- Agent tidak diberi workspace, shell, web, atau schedule tool.
- `maxSteps: 12` membatasi loop dan membantu tetap di bawah rate limit MCP.

## 10. Langkah 5: registrasi

Ubah `src/mastra/index.ts`:

1. Tambah import:

```ts
import { dataAnalyst } from './agents/data-analyst';
```

2. Ubah daftar agents:

```ts
agents: { agent, dataAnalyst },
```

Opsional, agar MCP server muncul di panel Studio:

```ts
import { fffMcp } from './mcp/fff';
...
mcpServers: await fffMcp.toMCPServerProxies(),
```

## 11. Langkah 6: verifikasi

Prasyarat:

```bash
cd /home/bagus/Projects/IoT/fff-backend
make run-api
```

Jalankan agent:

```bash
cd /home/bagus/Projects/IoT/agent
bun run dev
```

Buka `http://localhost:4111`, pilih **FFF Data Analyst**.

Checklist:

- [ ] Tool list berisi 15 tool baca dengan prefix `fff_`.
- [ ] Tidak ada `fff_issue_pump_command`, `fff_acknowledge_event`,
      `fff_resolve_event`.
- [ ] Prompt "Ringkas kondisi semua perangkat 24 jam terakhir" memanggil
      `fff_get_dashboard_summary` atau `fff_list_devices`.
- [ ] Prompt "Event aktif paling kritis apa?" memanggil `fff_list_events`.
- [ ] Prompt "Kenapa perangkat FFF-001 offline?" memanggil `fff_get_device_status`.
- [ ] Jawaban menyebut rentang waktu dan memisahkan fakta vs interpretasi.
- [ ] Agent tidak mengklaim melakukan aksi tulis.
- [ ] Follow-up message mengingat konteks thread (memory bekerja).
- [ ] Log `[mcp]` menampilkan tool yang dipanggil.
- [ ] `bun run build` lolos.

## 12. Risiko dan mitigasi

| Risiko | Mitigasi |
| --- | --- |
| Revisi protokol MCP tidak cocok | `protocolVersion: 'legacy'`; server Go menerima `2025-11-25` |
| API Go mati saat agent start | Tool loader lazy; agent tetap start, discovery dicoba saat request |
| Model kurang kuat untuk tool calling | Uji prompt pertama; jika perlu ganti `PRIVATE_GATEWAY_MODELS` |
| Agent memanggil tool berlebihan | `maxSteps: 12`; sesuaikan `MCP_RATE_LIMIT_PER_MIN` |
| Token bocor | Hanya di `.env`; `.env` sudah di `.gitignore` |
| Agent mendapat akses file/shell | Agent baru tidak diberi workspace/tool shell |
| Output tool berupa teks JSON | Prompt mengatur parsing dan larangan menampilkan JSON mentah |
| Memory butuh storage | Storage LibSQL sudah dikonfigurasi di `index.ts` |

## 13. Cleanup setelah stabil (nanti)

Setelah agent FFF Data Analyst terbukti berjalan:

- [ ] Hapus agent starter `agent` dari `src/mastra/index.ts`.
- [ ] Hapus atau biarkan `src/mastra/agents/agent.ts` sebagai referensi.
- [ ] Hapus `startScheduleTool`/`stopScheduleTool` bila tidak dipakai.
- [ ] Hapus workspace/sandbox dan tool web bila tidak diperlukan.
- [ ] Perbarui `metadata.suggestedPrompts` dan README project.

## 14. Urutan eksekusi

1. `bun add @mastra/mcp@^2.10.0`
2. Tambah env `FFF_MCP_URL` dan `MCP_API_KEY`.
3. Buat `src/mastra/mcp/fff.ts`.
4. Buat `src/mastra/agents/prompts/data-analyst.ts`.
5. Buat `src/mastra/agents/data-analyst.ts`.
6. Daftarkan `dataAnalyst` di `src/mastra/index.ts`.
7. Jalankan API Go.
8. Jalankan `bun run dev`.
9. Verifikasi checklist.
10. Setelah stabil, lakukan cleanup starter agent.
