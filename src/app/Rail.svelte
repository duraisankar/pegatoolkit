<script lang="ts">
  import Icon, { type IconName } from '#shared/ui/Icon.svelte'
  import About from './About.svelte'
  import GitHubLogo from './GitHubLogo.svelte'
  import { CONTACT, NAME, SOURCE } from './project.ts'
  import { theme } from './theme.svelte.ts'
  import { TOOLS } from './tools.ts'

  interface Props {
    /** The id of the tool it is beside, or 'home'. */
    tool: string
    /** Whether a file is open. Links then open a new tab, so it stays open. */
    busy?: boolean
    /** Shows the keyboard shortcuts. */
    help?: () => void
  }
  let { tool, busy = false, help }: Props = $props()
  const HOME = `${NAME} home`
  let about: About

  /** The control whose tip shows: the last one hovered or reached by keyboard. */
  let shown = $state('')
  const hide = () => (shown = '')
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && hide()} />

<!-- The tip repeats the control's name, so screen readers skip it. -->
{#snippet tip(id: string, text: string)}
  {#if shown === id}
    <span class="absolute top-1/2 left-full -translate-y-1/2 pl-1.5" aria-hidden="true">
      <span class="bg-ink text-page block rounded px-2 py-1 text-xs whitespace-nowrap shadow-lg">{text}</span>
    </span>
  {/if}
{/snippet}

{#snippet action(id: string, icon: IconName, label: string, run: () => void, key?: string, popup?: 'dialog')}
  <div class="relative" role="presentation" onpointerenter={() => (shown = id)} onpointerleave={hide}>
    <button class="text-soft hover:text-ink hover:bg-pick grid size-11 place-items-center rounded" aria-label={label} aria-keyshortcuts={key} aria-haspopup={popup} onclick={run} onfocus={(e) => e.currentTarget.matches(':focus-visible') && (shown = id)} onblur={hide}><Icon name={icon} class="size-6" /></button>
    {@render tip(id, key ? `${label} (${key})` : label)}
  </div>
{/snippet}

<!-- Above the list headings, so the tips are not covered. -->
<aside class="bg-chrome border-line relative z-20 flex w-14 shrink-0 flex-col items-center gap-1 border-r py-2" aria-label="App">
  <div class="relative mb-2" role="presentation" onpointerenter={() => (shown = 'app')} onpointerleave={hide}>
    <a
      class="hover:bg-pick grid size-11 place-items-center rounded"
      href="/"
      target={busy ? '_blank' : undefined}
      aria-label={busy ? `${HOME} (opens in a new tab)` : HOME}
      aria-current={tool === 'home' ? 'page' : undefined}
      onfocus={(e) => e.currentTarget.matches(':focus-visible') && (shown = 'app')}
      onblur={hide}><img src="/icon.svg" alt="" width="34" height="34" /></a
    >
    {@render tip('app', HOME)}
  </div>
  <nav class="flex flex-col gap-1" aria-label="Tools">
    {#each TOOLS as { id, path, name, icon } (id)}
      {const key = $derived(`tool-${id}`)}
      <div class="relative" role="presentation" onpointerenter={() => (shown = key)} onpointerleave={hide}>
        <a
          class="hover:text-ink hover:bg-pick grid size-11 place-items-center rounded {id === tool ? 'bg-pick text-ink' : 'text-soft'}"
          href="/{path}/"
          target={busy ? '_blank' : undefined}
          aria-label={busy ? `${name} (opens in a new tab)` : name}
          aria-current={id === tool ? 'page' : undefined}
          onfocus={(e) => e.currentTarget.matches(':focus-visible') && (shown = key)}
          onblur={hide}><Icon name={icon} class="size-6" /></a
        >
        {@render tip(key, name)}
      </div>
    {/each}
  </nav>
  <div class="mt-auto"></div>
  {#if help}
    {@render action('keyboard', 'keyboard', 'Keyboard shortcuts', help, '?')}
  {/if}
  {@render action('theme', theme.dark ? 'light' : 'dark', theme.dark ? 'Switch to light mode' : 'Switch to dark mode', () => theme.toggle())}
  <!-- A new tab, so the open trace stays. -->
  <div class="relative" role="presentation" onpointerenter={() => (shown = 'github')} onpointerleave={hide}>
    <a class="text-soft hover:text-ink hover:bg-pick grid size-11 place-items-center rounded" href={SOURCE} target="_blank" rel="noopener noreferrer" aria-label="Source on GitHub (opens in a new tab)" onfocus={(e) => e.currentTarget.matches(':focus-visible') && (shown = 'github')} onblur={hide}>
      <GitHubLogo class="size-6" />
    </a>
    {@render tip('github', 'Source on GitHub')}
  </div>
  <div class="relative" role="presentation" onpointerenter={() => (shown = 'contact')} onpointerleave={hide}>
    <a class="text-soft hover:text-ink hover:bg-pick grid size-11 place-items-center rounded" href={CONTACT} target="_blank" rel="noopener noreferrer" aria-label="Contact author on LinkedIn (opens in a new tab)" onfocus={(e) => e.currentTarget.matches(':focus-visible') && (shown = 'contact')} onblur={hide}><Icon name="contact" class="size-6" /></a>
    {@render tip('contact', 'Contact author on LinkedIn')}
  </div>
  {@render action('about', 'info', `About ${NAME}`, () => (hide(), about.show()), undefined, 'dialog')}
</aside>
<About bind:this={about} />
