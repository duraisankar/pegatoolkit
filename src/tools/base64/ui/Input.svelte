<!-- What is converted: a field for text, or the file that was opened. -->
<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import NotStored from '#shared/ui/NotStored.svelte'
  import type { Problem } from '../core/decode.ts'
  import { app, EDITABLE } from './state.svelte.ts'

  let { pasted }: { pasted: string } = $props()
  let field: HTMLTextAreaElement | undefined = $state()
  const encoding = $derived(app.layout.mode === 'encode')
  const count = (n: number, one: string) => `${n.toLocaleString('en')} ${one}${n === 1 ? '' : 's'}`
  /** Half of a character of two. UTF-8 can't have it. */
  const halved = $derived(encoding && app.file === null && /\p{Surrogate}/u.test(app.text))

  export const focus = () => field?.focus()
  export function goTo({ line, column }: Problem) {
    if (!field) return
    let at = 0
    for (let n = 1; n < line; n++) at = app.text.indexOf('\n', at) + 1
    at += column - 1
    field.focus()
    field.setSelectionRange(at, at + String.fromCodePoint(app.text.codePointAt(at)!).length)
  }
</script>

<section class="border-line flex min-h-0 min-w-0 flex-col max-lg:border-b lg:border-r" aria-labelledby="input-title">
  <div class="flex min-h-11 flex-wrap items-center gap-2 px-3 py-1.5">
    <h2 id="input-title" class="font-semibold">{#if app.name === null}<label for="input">{encoding ? 'Text' : 'Base64'}</label>{:else}{app.file ? 'File' : 'Text'}{/if}</h2>
    {#if encoding && app.file === null && app.text.includes('\n')}
      <label class="text-soft ml-auto flex items-center gap-2" title="A text field does not tell which line breaks a pasted text had">Line breaks
        <select class="field text-ink" value={app.breaks} onchange={(e) => app.breakWith(e.currentTarget.value as typeof app.breaks)}>
          <option value="lf">\n (Unix, Mac)</option>
          <option value="crlf">\r\n (Windows)</option>
        </select>
      </label>
    {/if}
  </div>
  {#if app.guessed}
    <p class="bg-chrome border-line flex flex-wrap items-center gap-x-3 gap-y-1 border-y px-3 py-1" role="status">
      {app.guessed === 'decode' ? 'This looks like Base64, so it was decoded.' : 'This does not look like Base64, so it was encoded.'}
      <button class="btn h-6" type="button" onclick={() => app.turn(encoding ? 'decode' : 'encode')}>{encoding ? 'Decode' : 'Encode'} it instead</button>
    </p>
  {:else if app.already}
    <p class="text-warn bg-warn-row border-line flex flex-wrap items-center gap-x-3 gap-y-1 border-y px-3 py-1" role="status">
      This looks like Base64 already, and is encoded once more.
      <button class="btn text-ink h-6" type="button" onclick={() => app.turn('decode')}>Decode it instead</button>
    </p>
  {/if}
  {#if halved}<p class="text-warn bg-warn-row border-line border-y px-3 py-1">This text has half of a character, which UTF-8 can not hold. It is encoded as �.</p>{/if}
  {#if app.name === null}
    <textarea
      bind:this={field}
      id="input"
      class="placeholder:text-soft min-h-0 w-full flex-1 resize-none bg-transparent px-3 py-2 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap [font-size-adjust:none] {encoding ? '' : 'break-all'}"
      spellcheck="false"
      autocomplete="off"
      autocapitalize="off"
      placeholder={encoding ? 'Paste or type text, or drop a file' : 'Paste Base64, a data URL or a PEM block, or drop a file with it'}
      value={app.text}
      oninput={(e) => app.edit(e.currentTarget.value)}
    ></textarea>
  {:else}
    <div class="min-h-0 flex-1 overflow-y-auto px-3 py-2">
      <div class="border-line flex items-center gap-3 rounded-md border px-4 py-3">
        <Icon name="page" class="text-tool-orange size-8 stroke-[1.2]" />
        <div class="min-w-0">
          <p class="font-semibold wrap-anywhere">{app.file ? app.name : pasted}</p>
          <p class="text-soft">{app.file ? count(app.file.size, 'byte') : `${count(app.text.length, 'character')}. More than ${EDITABLE.toLocaleString('en')} can not be edited here.`}</p>
        </div>
      </div>
    </div>
  {/if}
  <div class="text-soft border-line flex min-h-8.25 flex-wrap items-center gap-x-4 border-t px-3 py-1.5">
    {#if app.name === null && app.text}<p>{count([...app.text].length, 'character')}{encoding && app.result?.is === 'encoded' ? `, ${count(app.result.read, 'byte')} as UTF-8` : ''}</p>{/if}
    <p class="ml-auto"><NotStored /></p>
  </div>
</section>
