<!-- The result, how it is written or shown, and what has to be known about it. -->
<script lang="ts">
  import CopyButton from '#shared/ui/CopyButton.svelte'
  import Icon from '#shared/ui/Icon.svelte'
  import type { Problem } from '../core/decode.ts'
  import { nameOf, type View, VIEWS, viewOf } from '../core/look.ts'
  import { app } from './state.svelte.ts'

  let { goTo }: { goTo: (problem: Problem) => void } = $props()
  const encoding = $derived(app.layout.mode === 'encode')
  const decoded = $derived(app.result?.is === 'decoded' ? app.result : null)
  const problem = $derived(decoded?.problem ?? null)
  const size = $derived(app.result && !problem ? app.result.made.blob.size : null)
  const number = (n: number) => n.toLocaleString('en')

  const notes = $derived.by(() => {
    if (!decoded || problem) return []
    const { look, type, block } = decoded
    const own = viewOf(look)
    const bytes = app.chosen === null && own === 'hex'
    return [
      look.kind ? `This seems to be a ${look.kind.name}. Save it to open it.` : bytes ? 'This is not plain text, so its bytes are shown. Save it as a file, or choose another way to show it.' : '',
      type && `The data URL says that it is ${type}.`,
      block && `From the ${block} block.`,
    ].filter(Boolean)
  })
  const warnings = $derived([...(problem ? [] : (decoded?.notes ?? [])), ...(app.fits ? [] : [`Some bytes are not ${nameOf(app.view)}, and are shown and copied as �. Saving keeps them as they are.`])])
</script>

<section class="flex min-h-0 min-w-0 flex-col" aria-labelledby="output-title">
  <div class="flex min-h-11 flex-wrap items-center gap-2 px-3 py-1.5">
    <h2 id="output-title" class="font-semibold"><label for="output">{encoding ? 'Base64' : 'Decoded'}</label></h2>
    <div class="ml-auto flex flex-wrap items-center gap-2">
      {#if encoding}
        <select class="field" aria-label="How the Base64 is written" title="How the Base64 is written" value={app.layout.form} onchange={(e) => app.write(e.currentTarget.value as typeof app.layout.form)}>
          <option value="standard">Standard</option>
          <option value="url">URL-safe, without =</option>
          <option value="data">Data URL</option>
          <option value="mime">Lines of 76 (MIME)</option>
          <option value="pem">Lines of 64 (PEM)</option>
        </select>
      {:else}
        <select class="field" aria-label="How the result is shown" title="How the result is shown" value={app.chosen ?? ''} onchange={(e) => (app.chosen = (e.currentTarget.value || null) as View | null)}>
          <option value="">Automatic{decoded && !problem ? `: ${nameOf(viewOf(decoded.look))}` : ''}</option>
          {#each VIEWS as [view, name] (view)}<option value={view}>{name}</option>{/each}
        </select>
      {/if}
      <CopyButton of={[app.result, app.view]} disabled={size === null} title="Copy all of it" copy={() => app.copy()}>Copy</CopyButton>
      <button class="btn" type="button" disabled={size === null} title={encoding ? 'Save the Base64 as a text file' : 'Save what was decoded as a file'} onclick={() => app.save()}><Icon name="save" />Save</button>
    </div>
  </div>
  {#if problem}
    <div class="text-bad bg-bad-row border-line flex flex-wrap items-center gap-x-3 gap-y-1 border-y px-3 py-1.5">
      <p><span class="font-semibold">Line {number(problem.line)}, column {number(problem.column)}:</span> {problem.why}</p>
      {#if app.name === null}<button class="btn text-ink h-6" type="button" onclick={() => goTo(problem)}>Go to it</button>{/if}
    </div>
  {/if}
  {#if warnings.length}<ul class="text-warn bg-warn-row border-line space-y-1 border-y px-3 py-1.5">{#each warnings as note (note)}<li>{note}</li>{/each}</ul>{/if}
  {#if notes.length}<ul class="bg-chrome border-line space-y-1 border-y px-3 py-1.5">{#each notes as note (note)}<li>{note}</li>{/each}</ul>{/if}
  <textarea
    id="output"
    class="placeholder:text-soft min-h-0 w-full flex-1 resize-none bg-transparent px-3 py-2 font-mono text-xs leading-5 [font-size-adjust:none] {encoding ? 'break-all whitespace-pre-wrap' : app.view === 'hex' ? 'whitespace-pre' : 'wrap-anywhere whitespace-pre-wrap'}"
    readonly
    spellcheck="false"
    placeholder={problem ? 'Nothing is shown, as this is not Base64.' : 'The result is shown here.'}
    value={app.shown}
  ></textarea>
  <p class="text-soft border-line min-h-8.25 border-t px-3 py-1.5">
    {#if size !== null}{number(size)} {encoding ? (size === 1 ? 'character' : 'characters') : size === 1 ? 'byte' : 'bytes'}{#if app.cut}. <span class="text-warn">Only the first {number(app.result!.made.start.length)} are shown. Copy and Save take all of them.</span>{/if}{/if}
  </p>
  <!-- Said once it changes, not with every letter that is typed. -->
  <p class="sr-only" role="status">{problem ? 'This is not Base64' : size !== null ? (encoding ? 'Encoded' : 'Decoded') : ''}</p>
</section>
