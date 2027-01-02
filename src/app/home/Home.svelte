<!-- The home page. The build also renders it into index.html, so it must not touch the browser while rendering. -->
<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import { NAME, SOURCE } from '../project.ts'
  import Promises from '../Promises.svelte'
  import { TOOLS } from '../tools.ts'
  import CardArt from './CardArt.svelte'
</script>

<!-- Only the tools and the link have a colour, so that they stand out below the promises. -->
<main class="min-w-0 flex-1 overflow-y-auto px-4 text-sm leading-6 sm:px-8">
  <div class="mx-auto max-w-5xl pt-12 pb-16 sm:pt-20">
    <h1 class="text-3xl font-bold text-balance sm:text-4xl">Everyday tools for Pega developers <span aria-hidden="true">💪</span></h1>
    <p class="text-soft mt-3 text-base text-pretty">{NAME} is free, privacy-friendly and <a class="text-accent whitespace-nowrap underline" href={SOURCE} target="_blank" rel="noopener noreferrer">open source<span class="sr-only"> (opens in a new tab)</span><Icon name="newTab" class="ml-1 inline size-3.5 align-[-0.125em]" /></a>. Not affiliated with or endorsed by Pegasystems.</p>

    <div class="mt-8"><Promises class="gap-x-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5" /></div>

    <div class="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {#each TOOLS as t (t.id)}
        <!-- The link's ::after covers the card, so a click anywhere in it opens the tool. It also shows the focus. -->
        <article class="{t.tint} relative rounded-xl transition-shadow duration-150 hover:ring-1 hover:ring-current/50">
          <CardArt tool={t} />
          <!-- The room left free is for the picture, beside the text. -->
          <div class="text-ink relative h-full min-h-36 p-5 pr-28 text-pretty">
            <h2 class="text-xl font-semibold"><a class="after:outline-accent after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2" href="/{t.path}/">{t.name}</a></h2>
            <p class="text-soft mt-1">{t.card.opens}</p>
          </div>
        </article>
      {/each}
    </div>
  </div>
</main>
