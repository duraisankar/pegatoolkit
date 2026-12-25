<!-- What the start pages promise about privacy. firebase.json is what makes those about servers and calls true. -->
<script lang="ts">
  import Icon, { type IconName } from '#shared/ui/Icon.svelte'

  interface Props {
    /** The colour of the icons, as classes. Without it, as on the home page, they are small and grey, so the tools stand out, and stand above the text. */
    tint?: string
    /** Lays out the list, such as in columns. */
    class?: string
  }
  let { tint, class: cls = '' }: Props = $props()

  const PROMISES: [IconName, string, string][] = [
    ['cloudOff', 'Nothing is sent to a server.', 'This app has no backend. Its code runs only on your computer.'],
    ['storageOff', 'Your file is not stored.', 'This site keeps no copy of it.'],
    ['computer', 'All processing is client-side.', 'Unzipping, reading and searching happen in your browser.'],
  ]
  /** Only on the home page, as the start page of a tool has no room for them. */
  const MORE: typeof PROMISES = [
    ['cookieOff', 'Zero cookies.', 'Your settings and bookmarks stay in your browser.'],
    ['globeOff', 'Zero external API calls.', 'Everything loads from this site. No third-party scripts, analytics or AI.'],
  ]
</script>

<ul class="grid gap-y-5 {cls}">
  {#each tint ? PROMISES : [...PROMISES, ...MORE] as [icon, claim, detail] (claim)}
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
