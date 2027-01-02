<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import type { Request } from '../core/postman.ts'
  import Pairs from './Pairs.svelte'
  import { app } from './state.svelte.ts'

  let { request }: { request: Request } = $props()
  const MODES = [['none', 'None'], ['raw', 'Text'], ['urlencoded', 'URL-encoded form'], ['formdata', 'Form data'], ['file', 'File']] // prettier-ignore
  const LANGUAGES = [['json', 'JSON'], ['xml', 'XML'], ['html', 'HTML'], ['javascript', 'JavaScript'], ['text', 'Plain text']] // prettier-ignore
  const body = $derived(request.body)
  const mode = $derived(body && !body.disabled ? (body.mode ?? 'none') : 'none')
  /** A text field has only \n, so a body with \r\n gets it back when it is edited. */
  const windows = $derived(body?.raw?.includes('\r\n') ?? false)

  function choose(next: string) {
    if (next === 'none') {
      if (body) body.disabled = true
      return
    }
    const now = { ...body, mode: next }
    delete now.disabled
    if (next === 'raw') {
      now.raw ??= ''
      now.options ??= { raw: { language: 'json' } }
    }
    if (next === 'urlencoded') now.urlencoded ??= []
    if (next === 'formdata') now.formdata ??= []
    if (next === 'file') now.file ??= {}
    request.body = now
  }
</script>

<div class="flex h-full flex-col gap-3">
  <div class="flex items-center gap-2">
    <select class="field" aria-label="Kind of body" value={mode} onchange={(e) => choose(e.currentTarget.value)}>
      {#each MODES as [value, label] (value)}<option {value}>{label}</option>{/each}
      {#if !MODES.some(([m]) => m === mode)}<option value={mode}>{mode} (not supported)</option>{/if}
    </select>
    {#if mode === 'raw'}
      <select class="field" aria-label="Language of the body" value={body!.options?.raw?.language ?? 'text'} onchange={(e) => (body!.options = { ...body!.options, raw: { ...body!.options?.raw, language: e.currentTarget.value } })}>
        {#each LANGUAGES as [value, label] (value)}<option {value}>{label}</option>{/each}
      </select>
      <span class="text-soft">It sets Content-Type, unless a header does.</span>
    {/if}
  </div>
  {#if mode === 'raw'}
    <textarea class="field min-h-24 flex-1 resize-none py-1.5 font-mono text-xs leading-5" aria-label="Body" spellcheck="false" value={(body!.raw ?? '').replaceAll('\r\n', '\n')} oninput={(e) => (body!.raw = windows ? e.currentTarget.value.replaceAll('\n', '\r\n') : e.currentTarget.value)}></textarea>
  {:else if mode === 'urlencoded'}
    <Pairs what="form field" rows={body!.urlencoded ?? []} change={(rows) => (body!.urlencoded = rows)} />
  {:else if mode === 'formdata'}
    <Pairs what="form field" files rows={body!.formdata ?? []} change={(rows) => (body!.formdata = rows)} />
  {:else if mode === 'file'}
    {const holder = $derived(body!.file ?? body!)}
    <label class="btn focus-within:border-accent self-start"><Icon name="open" />{app.files.get(holder)?.[0]?.name ?? (body!.file?.src ? `Choose ${body!.file.src.split(/[\\/]/).at(-1)}` : 'Choose a file')}<input class="sr-only" type="file" aria-label="File of the body" onchange={(e) => app.takeFiles(holder, e.currentTarget)} /></label>
  {:else if mode !== 'none'}
    <p class="text-warn">This kind of body can't be used here. It is kept as it is, and exported again.</p>
  {/if}
</div>
