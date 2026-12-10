// Thin client for the P2/P3 API (ARCHITECTURE §16). Errors come back as { error: code, ...extra }.

export class ApiError extends Error {
  constructor(public status: number, public code: string, public extra: Record<string, any> = {}) {
    super(code)
  }
}

export async function api<T = any>(path: string, init: { method?: string; json?: unknown; body?: BodyInit } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  let body = init.body
  if (init.json !== undefined) {
    headers['content-type'] = 'application/json'
    body = JSON.stringify(init.json)
  }
  let res: Response
  try {
    res = await fetch(path, { method: init.method ?? 'GET', headers, body, credentials: 'same-origin' })
  } catch {
    throw new ApiError(0, 'network')
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    const { error, ...extra } = data ?? {}
    throw new ApiError(res.status, typeof error === 'string' ? error : 'http_' + res.status, extra)
  }
  return (res.headers.get('content-type')?.includes('json') ? res.json() : res.text()) as Promise<T>
}

/** multipart upload with progress (fetch can't report upload progress). */
export function upload<T = any>(path: string, form: FormData, onProgress: (ratio: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', path)
    xhr.upload.onprogress = e => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onerror = () => reject(new ApiError(0, 'network'))
    xhr.onload = () => {
      let data: any = {}
      try {
        data = JSON.parse(xhr.responseText)
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data)
      else {
        const { error, ...extra } = data ?? {}
        reject(new ApiError(xhr.status, typeof error === 'string' ? error : 'http_' + xhr.status, extra))
      }
    }
    xhr.send(form)
  })
}

export interface Meta {
  domain: string
  activationOpen: boolean
  shutdownAt: string | null
  noticeFrom: string | null
  /** BUY_URL, the same shop link as the landing page's 「去购买」. Empty hides 「购买」. */
  buyUrl: string
}

let meta: Promise<Meta> | null = null
export const getMeta = () => (meta ??= api<Meta>('/api/meta').catch(error => {
  meta = null
  throw error
}))
