<!-- What the start pages promise about privacy. firebase.json is what makes those about servers and calls true. -->
<script lang="ts" module>
  import type { IconName } from '#shared/ui/Icon.svelte'

  export type Claim = [icon: IconName, claim: string, detail: string]
</script>

<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'

  interface Props {
    /** The colour of the icons, as classes. Without it, as on the home page, they are small and grey, so the tools stand out, and stand above the text. */
    tint?: string
    /** Lays out the list, such as in columns. */
    class?: string
    /** Those of a tool that does not only read files. */
    promises?: Claim[]
  }
  const FILES: Claim[] = [
    ['cloudOff', 'Nothing is sent to a server.', 'This app has no backend. Its code runs only on your computer.'],
    ['storageOff', 'Your file is not stored.', 'This site keeps no copy of it.'],
    ['computer', 'All processing is client-side.', 'Unzipping, reading and searching happen in your browser.'],
  ]
  /** For the home page, so they hold for every tool. */
  const SITE: Claim[] = [
    ['cloudOff', 'No backend.', 'This site has no server that gets your data. Its code runs only on your computer.'],
    ['storageOff', 'Traces and logs are not stored.', 'This site keeps no copy of them, and sends them nowhere.'],
    ['send', 'Only you send requests.', 'The REST client calls the servers you choose, straight from your browser.'],
    ['cookieOff', 'Zero cookies.', 'Settings, bookmarks and collections stay in your browser.'],
    ['globeOff', 'Zero third parties.', 'Everything loads from this site. No scripts of others, analytics or AI.'],
  ]
  let { tint, class: cls = '', promises = tint ? FILES : SITE }: Props = $props()
</script>

<ul class="grid gap-y-5 {cls}">
  {#each promises as [icon, claim, detail] (claim)}
    <li class="flex {tint ? 'gap-4' : 'flex-col gap-2'}">
      {#if tint}
        <span class="{tint} grid size-12 shrink-0 place-items-center rounded-md"><Icon name={icon} class="size-8 stroke-[1.2]" /></span>
      {:else}
        <Icon name={icon} class="text-soft size-6 stroke-[1.2]" />
      {/if}
      <p class="text-soft text-pretty"><strong class="text-ink block font-semibold">{claim}</strong> {detail}</p>
    </li>
  {/each}
</ul>
