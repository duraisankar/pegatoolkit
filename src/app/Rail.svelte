<!-- The bar at the left of every page. In a window narrower than 1024 px it is at the top, with the tools in a menu. -->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon, { type IconName } from '#shared/ui/Icon.svelte'
  import Menu from '#shared/ui/Menu.svelte'
  import About from './About.svelte'
  import GitHubLogo from './GitHubLogo.svelte'
  import { NAME, SOURCE } from './project.ts'
  import StorageDialog, { type Apart } from './StorageDialog.svelte'
  import { theme } from './theme.svelte.ts'
  import ToolIcon from './ToolIcon.svelte'
  import { TOOLS } from './tools.ts'

  interface Props {
    /** The id of the tool it is beside, or 'home'. */
    tool: string
    /** Whether a file is open. Links then open a new tab, so it stays open. */
    busy?: boolean
    /** Shows the keyboard shortcuts. */
    help?: () => void
    /** What the tool keeps in the browser besides its items in `stored`. */
    apart?: Apart
  }
  let { tool, busy = false, help, apart }: Props = $props()
  const HOME = `${NAME} home`
  let about: About
  let storage: StorageDialog

  /** The control whose tip shows: the last one hovered or reached by keyboard. */
  let shown = $state('')
  const hide = () => (shown = '')
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && hide()} />

<!-- The tip repeats the control's name, so screen readers skip it. In the bar at the top it is below its control, and kept inside the window. -->
{#snippet tip(id: string, text: string)}
  {#if shown === id}
    <span class="absolute top-1/2 left-full -translate-y-1/2 pl-1.5 max-lg:top-full max-lg:translate-y-0 max-lg:pt-1.5 max-lg:pl-0 {id === 'app' ? 'max-lg:left-0' : 'max-lg:right-0 max-lg:left-auto'}" aria-hidden="true">
      <span class="bg-ink text-page block rounded px-2 py-1 text-xs whitespace-nowrap shadow-lg">{text}</span>
    </span>
  {/if}
{/snippet}

<!-- What a link shows. While a file is open, it fades when pointed at or reached by keyboard, below the sign for a new tab. -->
{#snippet face(picture: Snippet)}
  {#if busy}
    <span class="transition-opacity duration-150 group-hover:opacity-25 group-focus-visible:opacity-25">{@render picture()}</span>
    <Icon name="newTab" class="text-ink absolute inset-0 m-auto size-6 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100" />
  {:else}{@render picture()}{/if}
{/snippet}

{#snippet action(id: string, icon: IconName, label: string, run: (e: MouseEvent & { currentTarget: Element }) => void, key?: string, popup?: 'dialog')}
  <div class="relative" role="presentation" onpointerenter={() => (shown = id)} onpointerleave={hide}>
    <button class="text-soft hover:text-ink hover:bg-pick grid size-11 place-items-center rounded max-sm:w-10" aria-label={label} aria-keyshortcuts={key} aria-haspopup={popup} onclick={run} onfocus={(e) => e.currentTarget.matches(':focus-visible') && (shown = id)} onblur={hide}><Icon name={icon} class="size-6" /></button>
    {@render tip(id, key ? `${label} (${key})` : label)}
  </div>
{/snippet}

<!-- Above the list headings, so the tips are not covered. -->
<aside class="bg-chrome border-line relative z-20 flex w-14 shrink-0 flex-col items-center gap-1 border-r py-2 max-lg:h-12 max-lg:w-full max-lg:flex-row max-lg:gap-0 max-lg:border-r-0 max-lg:border-b max-lg:px-2 max-lg:py-0 max-sm:px-1" aria-label="App">
  <div class="relative mb-2 max-lg:mb-0" role="presentation" onpointerenter={() => (shown = 'app')} onpointerleave={hide}>
    <a
      class="group hover:bg-pick relative grid size-11 place-items-center rounded"
      href="/"
      target={busy ? '_blank' : undefined}
      aria-label={busy ? `${HOME} (opens in a new tab)` : HOME}
      aria-current={tool === 'home' ? 'page' : undefined}
      onfocus={(e) => e.currentTarget.matches(':focus-visible') && (shown = 'app')}
      onblur={hide}>{#snippet logo()}<img src="/icon.svg" alt="" width="34" height="34" />{/snippet}{@render face(logo)}</a
    >
    {@render tip('app', HOME)}
  </div>
  <nav aria-label="Tools">
    <div class="flex flex-col gap-1 max-lg:hidden">
      {#each TOOLS as t (t.id)}
        {const { id, path, name } = $derived(t)}
        {const key = $derived(`tool-${id}`)}
        <div class="relative" role="presentation" onpointerenter={() => (shown = key)} onpointerleave={hide}>
          <a
            class="group hover:bg-pick relative grid size-11 place-items-center rounded {id === tool ? 'bg-pick' : ''}"
            href="/{path}/"
            target={busy ? '_blank' : undefined}
            aria-label={busy ? `${name} (opens in a new tab)` : name}
            aria-current={id === tool ? 'page' : undefined}
            onfocus={(e) => e.currentTarget.matches(':focus-visible') && (shown = key)}
            onblur={hide}>{#snippet icon()}<ToolIcon tool={t} />{/snippet}{@render face(icon)}</a
          >
          {@render tip(key, name)}
        </div>
      {/each}
    </div>
    <div class="lg:hidden">
      <Menu label="Tools" class="border-line bg-page hover:border-soft ml-1 inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-sm sm:ml-2">
        {#snippet button()}<Icon name="apps" />Tools<Icon name="caret" class="fill-current" />{/snippet}
        {#snippet children(close)}
          <ul class="flex w-64 flex-col py-1 text-sm">
            {#each TOOLS as t (t.id)}
              <li>
                <a class="hover:bg-hover flex min-h-11 items-center gap-3 px-3 {t.id === tool ? 'bg-pick font-semibold' : ''}" href="/{t.path}/" target={busy ? '_blank' : undefined} aria-current={t.id === tool ? 'page' : undefined} onclick={close}>
                  <ToolIcon tool={t} />{t.name}
                  {#if busy}<span class="sr-only"> (opens in a new tab)</span><Icon name="newTab" class="text-soft ml-auto size-3.5" />{/if}
                </a>
              </li>
            {/each}
          </ul>
        {/snippet}
      </Menu>
    </div>
  </nav>
  <div class="mt-auto max-lg:ml-auto"></div>
  {#if help}
    {@render action('keyboard', 'keyboard', 'Keyboard shortcuts', help, '?')}
  {/if}
  {@render action('storage', 'storage', 'Stored in this browser', () => (hide(), storage.show()), undefined, 'dialog')}
  {@render action('theme', theme.dark ? 'light' : 'dark', theme.dark ? 'Switch to light mode' : 'Switch to dark mode', (e) => theme.toggle(e.currentTarget))}
  <!-- A new tab, so the open trace stays. -->
  <div class="relative" role="presentation" onpointerenter={() => (shown = 'github')} onpointerleave={hide}>
    <a class="text-soft hover:text-ink hover:bg-pick grid size-11 place-items-center rounded max-sm:w-10" href={SOURCE} target="_blank" rel="noopener noreferrer" aria-label="Source on GitHub (opens in a new tab)" onfocus={(e) => e.currentTarget.matches(':focus-visible') && (shown = 'github')} onblur={hide}>
      <GitHubLogo class="size-6" />
    </a>
    {@render tip('github', 'Source on GitHub')}
  </div>
  {@render action('about', 'info', `About ${NAME}`, () => (hide(), about.show()), undefined, 'dialog')}
</aside>
<About bind:this={about} />
<StorageDialog bind:this={storage} {tool} {busy} {apart} />
