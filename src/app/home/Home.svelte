<!-- The home page. The build also renders it into index.html, so it must not touch the browser while rendering. -->
<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import { NAME, SOURCE } from '../project.ts'
  import Promises from '../Promises.svelte'
  import { TOOLS } from '../tools.ts'

  let { dropped = false }: { dropped?: boolean } = $props()
</script>

<main class="min-w-0 flex-1 overflow-y-auto px-4 text-sm leading-6 sm:px-8">
  <div class="mx-auto max-w-5xl pt-9 pb-16">
    <p class="text-accent text-center text-base font-semibold">{NAME}</p>
    <h1 class="mt-1 text-center text-3xl font-semibold text-balance">Open Pega traces and logs in your browser</h1>
    {#if dropped}<p class="text-bad bg-bad-row mt-6 rounded px-4 py-3" role="alert">Choose a tool first, then drop your file there.</p>{/if}

    <div class="mt-8 grid gap-6 md:grid-cols-2">
      {#each TOOLS as t (t.id)}
        <!-- The link's ::after covers the card, so a click anywhere in it opens the tool. -->
        <section class="border-panel-edge bg-panel hover:border-accent relative flex flex-col rounded-lg border p-6 shadow-md sm:p-8">
          <h2 class="flex items-center gap-2 text-xl font-semibold"><Icon name={t.icon} class="text-accent size-6" />{t.name}</h2>
          <p class="mt-2">{t.card.text}</p>
          <ul class="mt-4 mb-6 space-y-2">
            {#each t.card.points as point (point)}
              <li class="flex gap-2"><Icon name="check" class="text-accent mt-1" />{point}</li>
            {/each}
          </ul>
          <p class="text-soft mt-auto">{t.card.opens}</p>
          <a class="bg-accent text-on-accent mt-4 flex h-10 items-center justify-center gap-2 rounded px-5 font-semibold after:absolute after:inset-0 after:rounded-lg" href="/{t.path}/">Open the {t.name.toLowerCase()}</a>
        </section>
      {/each}
    </div>

    <div class="mt-12 grid gap-x-16 gap-y-6 md:grid-cols-2">
      <div>
        <p class="text-base font-semibold">Made for Pega developers.</p>
        <p class="mt-2">You don't need Java, an account or access to the Pega system the files came from. Free and <a class="text-accent underline" href={SOURCE}>open source</a>, and not affiliated with or endorsed by Pegasystems.</p>
      </div>
      <div><Promises /></div>
    </div>
  </div>
</main>
