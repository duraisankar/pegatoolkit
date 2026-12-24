<!-- The home page. The build also renders it into index.html, so it must not touch the browser while rendering. -->
<script lang="ts">
  import { NAME, SOURCE } from '../project.ts'
  import Promises from '../Promises.svelte'
  import { TOOLS } from '../tools.ts'

  let { dropped = false }: { dropped?: boolean } = $props()
</script>

<main class="min-w-0 flex-1 overflow-y-auto px-4 text-sm leading-6 sm:px-8">
  <div class="mx-auto max-w-5xl pt-12 pb-16 sm:pt-16">
    <h1 class="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Open Pega traces and logs in your browser</h1>
    <p class="text-soft mt-3 max-w-2xl text-base text-pretty">{NAME} is free and <a class="text-accent underline" href={SOURCE}>open source</a>. You don't need Java, an account or access to the Pega system the files came from.</p>
    {#if dropped}<p class="text-bad bg-bad-row mt-6 rounded px-4 py-3" role="alert">Choose a tool first, then drop your file there.</p>{/if}

    <div class="mt-10 grid gap-x-10 gap-y-14 md:grid-cols-2">
      {#each TOOLS as t (t.id)}
        <!-- The link's ::after covers the section, so a click anywhere in it opens the tool. -->
        <section class="group relative flex flex-col items-start">
          <img class="h-52 w-full rounded-md object-cover object-left-top lg:h-auto" src={t.card.picture} width="520" height="260" alt="" />
          <h2 class="mt-6 text-xl font-semibold group-hover:underline">{t.name}</h2>
          <p class="mt-1 text-base">{t.card.text}</p>
          <ul class="text-soft mt-3 mb-5">
            {#each t.card.points as point (point)}<li>{point}</li>{/each}
          </ul>
          <p class="mt-auto">{t.card.opens}</p>
          <a class="bg-accent text-on-accent mt-4 flex h-10 items-center rounded px-5 font-semibold after:absolute after:inset-0 focus-visible:outline-offset-2" href="/{t.path}/">Open the {t.name.toLowerCase()}</a>
        </section>
      {/each}
    </div>

    <div class="border-line mt-16 border-t pt-8"><Promises class="gap-x-10 md:grid-cols-3" /></div>
    <p class="text-soft mt-10">Not affiliated with or endorsed by Pegasystems.</p>
  </div>
</main>
