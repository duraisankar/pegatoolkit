<!-- The home page. The build also renders it into index.html, so it must not touch the browser while rendering. -->
<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import { NAME, SOURCE } from '../project.ts'
  import Promises from '../Promises.svelte'
  import { TOOLS } from '../tools.ts'

  let { dropped = false }: { dropped?: boolean } = $props()
</script>

<main class="min-w-0 flex-1 overflow-y-auto px-4 text-sm leading-6 sm:px-8">
  <div class="mx-auto max-w-5xl pt-12 pb-16 sm:pt-16">
    <h1 class="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Open Pega traces and logs in your browser</h1>
    <p class="text-soft mt-3 max-w-2xl text-base text-pretty">{NAME} is free and <a class="text-accent underline" href={SOURCE}>open source</a>. Not affiliated with or endorsed by Pegasystems.</p>
    {#if dropped}<p class="text-bad bg-bad-row mt-6 rounded px-4 py-3" role="alert">Choose a tool first, then drop your file there.</p>{/if}

    <div class="mt-8"><Promises class="gap-x-10 md:grid-cols-3" /></div>

    <div class="mt-10 grid gap-6 md:grid-cols-2">
      {#each TOOLS as t (t.id)}
        <!-- The link's ::after covers the card, so a click anywhere in it opens the tool. It also shows the focus. -->
        <section class="border-line hover:border-soft group relative flex flex-col rounded-md border p-6">
          <div class="flex items-center gap-4">
            <span class="{t.zone} grid size-12 shrink-0 place-items-center rounded-md text-white"><Icon name={t.icon} class="size-8 stroke-[1.2]" /></span>
            <h2 class="flex-1 text-xl font-semibold"><a class="after:outline-accent after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:outline-2" href="/{t.path}/">{t.name}</a></h2>
            <Icon name="next" class="text-soft group-hover:text-ink size-6" />
          </div>
          <p class="mt-4 text-base">{t.card.opens}</p>
          <ul class="text-soft mt-3">
            {#each t.card.points as point (point)}<li>{point}</li>{/each}
          </ul>
        </section>
      {/each}
    </div>
  </div>
</main>
