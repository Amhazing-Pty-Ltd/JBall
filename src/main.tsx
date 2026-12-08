import { MantineProvider, createTheme, type MantineColorsTuple } from '@mantine/core'
import '@mantine/core/styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'tinybase/ui-react'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './index.css'
import { isDevSite } from './lib/env'
import { requestReload } from './lib/update'
import { listen as listenForSound } from './sound/sfx'
import { startPersistence, store } from './store/store'
import { DevRibbon } from './ui/DevRibbon'

// Make the dev deployment obvious in the browser tab, not just on the page.
if (isDevSite()) document.title = `DEV · ${document.title}`

// Registered here rather than by an injected script, so the CSP keeps script-src 'self'.
registerSW({ immediate: true, onNeedReload: () => requestReload(() => window.location.reload()) })

// Wake the audio on every tap and key, so the game's sounds can follow them (src/sound/sfx.ts).
listenForSound()

// Amhazing yellow (#FFE800, the brand's canonical yellow) at shade 6.
const brand: MantineColorsTuple = ['#fffde1', '#fff9b8', '#fff48a', '#fff05c', '#ffec33', '#ffea14', '#ffe800', '#e0cc00', '#b8a700', '#8f8200']

const theme = createTheme({
  colors: { brand },
  primaryColor: 'brand',
  primaryShade: 6,
  autoContrast: true,
  // Dialogs fade and scale in; not for people who asked for less motion.
  respectReducedMotion: true,
  defaultRadius: 'md',
  fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
})

async function boot(): Promise<void> {
  // Load saved scores before the first render, so the menu shows them at once.
  await startPersistence()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Provider store={store}>
        <MantineProvider theme={theme} defaultColorScheme="auto">
          <DevRibbon />
          <App />
        </MantineProvider>
      </Provider>
    </StrictMode>,
  )
}

void boot()
