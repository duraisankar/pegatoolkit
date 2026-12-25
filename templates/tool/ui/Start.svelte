<!-- The start page. The build also renders it into the HTML, so it must not touch the browser while rendering. -->
<script lang="ts">
  import StartPage from '#app/StartPage.svelte'
  import type { IconName } from '#shared/ui/Icon.svelte'
  import { tool } from '../tool.ts'

  let { pick, error, chooser = $bindable() }: { pick?: () => void; error?: string; chooser?: HTMLButtonElement } = $props()

  const PARTS: [IconName, string, string][] = [
    ['search', 'TODO: a feature', 'TODO: what it is good for.'],
    ['filter', 'TODO: another feature', 'TODO: what it is good for.'],
  ]
</script>

<StartPage title="TODO: what this page opens" hint="or drop one here" formats={['.txt', '.log']} limit="TODO: how large they can be" intro="TODO: which files can be opened." parts={{ title: 'TODO: what it does for you', items: PARTS }} zone={tool.zone} tint={tool.tint} bind:chooser {pick} {error} />
