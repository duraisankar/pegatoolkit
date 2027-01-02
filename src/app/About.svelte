<script lang="ts">
  import Icon, { type IconName } from '#shared/ui/Icon.svelte'
  import { version } from '../../package.json'
  import { CHANGELOG, type Kind, KINDS, SHOWN } from './changelog.ts'
  import GitHubLogo from './GitHubLogo.svelte'
  import { CONTACT, NAME, SOURCE } from './project.ts'

  const LOOKS: Record<Kind, { icon: IconName; tone: string }> = {
    new: { icon: 'plus', tone: 'text-tool-green' },
    improved: { icon: 'up', tone: 'text-accent' },
    fixed: { icon: 'check', tone: 'text-tool-orange' },
  }
  const kinds = Object.keys(KINDS) as Kind[]

  let dialog: HTMLDialogElement
  export const show = () => dialog.showModal()
</script>

<dialog
  bind:this={dialog}
  closedby="any"
  aria-labelledby="about-title"
  class="bg-page text-ink border-line m-auto max-h-[85vh] w-[28rem] max-w-[92vw] overflow-auto rounded-md border p-5 shadow-lg"
>
  <form method="dialog" class="flex items-start gap-3">
    <img src="/icon.svg" alt="" width="40" height="40" />
    <div class="min-w-0 flex-1">
      <h1 id="about-title" class="text-lg font-semibold">{NAME}</h1>
      <p class="text-soft">Version {version}</p>
    </div>
    <button class="text-soft hover:text-ink hover:bg-pick -mt-1 -mr-1 grid size-8 shrink-0 place-items-center rounded" aria-label="Close"><Icon name="close" /></button>
  </form>
  <p class="mt-4">Opens Pega Tracer files and PegaRULES logs in your browser, with advanced filtering, multiple views and full search. Traces and logs never leave your computer. The REST client sends only the requests you send, straight to the servers you choose. The JSON formatter, JWT decoder and Base64 converter keep what you paste or open on your computer too.</p>
  <p class="mt-3">Open source under the Apache 2.0 licence.</p>
  <section class="border-line mt-4 border-t pt-3" aria-labelledby="changelog-title">
    <h2 id="changelog-title" class="flex items-center gap-2 font-semibold"><Icon name="changelog" class="text-soft" />Changelog</h2>
    {#each CHANGELOG.slice(0, SHOWN) as { version, date, changes }, i (version)}
      <details name="release" open={i === 0} class="group">
        <summary class="flex list-none items-center gap-2 py-1.5 [&::-webkit-details-marker]:hidden"><span class="font-semibold">{version}</span><span class="text-soft flex-1">{date}</span><Icon name="chevron" class="group-open:rotate-180" /></summary>
        {#each kinds.filter((kind) => changes[kind]) as kind (kind)}
          <h3 class="mt-1 flex items-center gap-1.5 font-semibold {LOOKS[kind].tone}"><Icon name={LOOKS[kind].icon} class="size-3.5" />{KINDS[kind]}</h3>
          <ul class="mt-1 list-disc space-y-1 pb-2 pl-5">
            {#each changes[kind] as change (change)}
              <li>{change}</li>
            {/each}
          </ul>
        {/each}
      </details>
    {/each}
  </section>
  <div class="mt-4 flex flex-wrap gap-2">
    <a class="btn" href={SOURCE} target="_blank" rel="noopener noreferrer"><GitHubLogo class="size-4" />Source on GitHub<span class="sr-only"> (opens in a new tab)</span><Icon name="newTab" class="text-soft size-3.5" /></a>
    <a class="btn" href={CONTACT} target="_blank" rel="noopener noreferrer"><Icon name="contact" />Contact author on LinkedIn<span class="sr-only"> (opens in a new tab)</span><Icon name="newTab" class="text-soft size-3.5" /></a>
  </div>
  <p class="text-soft border-line mt-4 border-t pt-3 text-xs">Not affiliated with or endorsed by Pegasystems.</p>
</dialog>
