<!-- What the start page of every tool has. The build also renders it into the HTML, so it must not touch the browser while rendering. -->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon, { type IconName } from '#shared/ui/Icon.svelte'
  import FileTypes from './FileTypes.svelte'
  import { BROWSERS, SOURCE } from './project.ts'
  import Promises, { type Claim } from './Promises.svelte'

  interface Props {
    title: string
    /** Why the last file could not be opened. */
    error?: string
    pick?: () => void
    /** The main button, which chooses files unless the tool has another `label` for it. To give it the keyboard back. */
    chooser?: HTMLButtonElement
    label?: string
    icon?: IconName
    /** Below the button: "or drop them here". */
    hint: string
    /** The endings of files that can be opened, such as ".zip". Drawn above the button, if there are any. */
    formats: string[]
    /** How large they can be. Follows the hint. */
    limit?: string
    /** Which files can be opened, in a sentence or two. */
    intro: string
    /** The tool's colour, as a class. */
    zone: string
    /** The colour of the icons, as classes. */
    tint: string
    /** The button that opens something made up to try the tool with. Without it there is none. */
    sampleLabel?: string
    sample?: () => void
    /** Another way to start, beside the main button. */
    also?: { label: string; icon: IconName; run?: () => void }
    /** What it promises about privacy, when that differs from a tool that only reads files. */
    promises?: Claim[]
    /** What the tool can do. */
    parts: { title: string; items: [icon: IconName, name: string, text: string][] }
    /** More sections, below the parts. */
    children?: Snippet
  }
  let { title, error = '', pick, chooser = $bindable(), label = 'Choose files', icon = 'open', hint, formats, limit, intro, zone, tint, sampleLabel, sample, also, promises, parts, children }: Props = $props()
  const MAIN = 'text-drop-ink flex h-10 items-center gap-2 rounded bg-white px-5 font-semibold tracking-wide uppercase hover:bg-white/90'
</script>

<!-- Four text sizes: 3xl for the title, xl for section headings, base for what is under them, sm for the rest. The title is bold, other headings are semibold, as in the app. -->
<main class="min-w-0 flex-1 overflow-y-auto px-4 text-sm leading-6 sm:px-8">
  <div class="mx-auto max-w-5xl pt-9">
    <h1 class="text-center text-3xl font-bold text-balance">{title}</h1>
    {#if error}<p class="text-bad bg-bad-row mt-6 scroll-mt-6 rounded px-4 py-3" role="alert" {@attach (el) => el.scrollIntoView({ block: 'nearest' })}>{error}</p>{/if}

    <!-- The button's ::after covers the zone, so a click anywhere in it opens the chooser. Files can be dropped on the whole window. -->
    <div class="{zone} relative mt-6 rounded-lg p-2.5 text-white">
      <div class="bg-drop-ink/10 flex min-h-56 flex-col items-center justify-center gap-3 rounded border border-dashed border-white px-4 py-8">
        {#if formats.length}<FileTypes {formats} />{/if}
        <div class="flex flex-wrap justify-center gap-3">
          <button bind:this={chooser} type="button" class="{MAIN} after:absolute after:inset-0 after:rounded-lg" onclick={() => pick?.()}><Icon name={icon} />{label}</button>
          {#if also}<button type="button" class="{MAIN} relative z-10" onclick={() => also.run?.()}><Icon name={also.icon} />{also.label}</button>{/if}
        </div>
        <p class="text-center text-balance">{hint}.{limit ? ` ${limit}.` : ''}</p>
        {#if sampleLabel}
          <!-- Above the ::after of the chooser. -->
          <button type="button" class="relative z-10 mt-1 flex min-h-9 items-center gap-2 rounded border border-white px-4 py-1 font-semibold hover:bg-white/15" onclick={() => sample?.()}><Icon name="play" />{sampleLabel}</button>
        {/if}
      </div>
    </div>

    <div class="mt-6 grid gap-x-16 gap-y-6 md:grid-cols-2">
      <div>
        <p>{intro}</p>
        <p class="mt-2">Works in <strong class="font-semibold">{BROWSERS}</strong>. Free and <a class="text-accent underline" href={SOURCE}>open source</a>.</p>
      </div>
      <div><Promises {tint} {promises} /></div>
    </div>
  </div>

  <section class="mx-auto mt-16 max-w-5xl last:pb-16" aria-labelledby="parts-title">
    <h2 id="parts-title" class="text-center text-xl font-semibold text-balance">{parts.title}</h2>
    <!-- Four half columns, so that an odd last part can stand in the middle. -->
    <div class="mt-8 grid gap-x-16 gap-y-8 md:grid-cols-4">
      {#each parts.items as [icon, name, text] (name)}
        <div class="flex gap-4 md:col-span-2 md:last:odd:col-start-2">
          <span class="{tint} grid size-12 shrink-0 place-items-center rounded-md"><Icon name={icon} class="size-8 stroke-[1.2]" /></span>
          <div class="min-w-0">
            <h3 class="text-base font-semibold">{name}</h3>
            <p class="text-pretty">{text}</p>
          </div>
        </div>
      {/each}
    </div>
  </section>

  {@render children?.()}
</main>
