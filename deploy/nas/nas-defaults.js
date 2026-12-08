// Runs from index.html before the deferred app modules.
// AIRI stores settings in localStorage. A key that already exists stays.
// ?reset-nas-defaults=1 writes the NAS values again.
// String keys match VueUse's string serializer (raw text, not JSON).
// Objects match JSON.stringify. The card map matches VueUse's Map serializer.
(() => {
  const storage = globalThis.localStorage
  if (!storage)
    return

  let reset = false
  try {
    reset = new URLSearchParams(globalThis.location.search).get('reset-nas-defaults') === '1'
  }
  catch {
    reset = false
  }

  function absent(key) {
    return storage.getItem(key) === null
  }

  function writeRaw(key, value) {
    if (!reset && !absent(key))
      return
    storage.setItem(key, value)
  }

  function writeJson(key, value) {
    writeRaw(key, JSON.stringify(value))
  }

  const origin = globalThis.location.origin
  const chatBaseUrl = `${origin}/openclaw/v1/`
  const speechBaseUrl = `${origin}/unspeech/v1/`
  const cardId = 'nas-linara'
  const prompt = 'Du bist Linara. Antworte kurz, natürlich und gesprochen auf Deutsch.'

  writeJson('settings/providers/configured', {
    'openai-compatible': {
      id: 'openai-compatible',
      definitionId: 'openai-compatible',
      config: {
        api: 'chat-completions',
        apiKey: 'nas-proxy',
        baseUrl: chatBaseUrl,
      },
      status: 'configured',
      configuredBy: 'user',
    },
    'elevenlabs': {
      id: 'elevenlabs',
      definitionId: 'elevenlabs',
      config: {
        apiKey: 'nas-proxy',
        baseUrl: speechBaseUrl,
        voiceSettings: {
          similarityBoost: 0.75,
          stability: 0.5,
        },
      },
      status: 'configured',
      configuredBy: 'user',
    },
    'browser-web-speech-api': {
      id: 'browser-web-speech-api',
      definitionId: 'browser-web-speech-api',
      config: {
        language: 'de-DE',
        continuous: true,
        interimResults: true,
        maxAlternatives: 1,
      },
      status: 'configured',
      configuredBy: 'user',
    },
  })

  writeJson('settings/providers/added', {
    'openai-compatible': true,
    'elevenlabs': true,
    'browser-web-speech-api': true,
  })

  writeRaw('settings/consciousness/active-provider', 'openai-compatible')
  writeRaw('settings/consciousness/active-model', 'openclaw/main')

  writeRaw('settings/speech/active-provider', 'elevenlabs')
  writeRaw('settings/speech/active-model', 'eleven_flash_v2_5')
  writeRaw('settings/speech/voice', 'Xb7hH8MSUJpSbSDYk0k2')
  writeRaw('settings/speech/enabled', 'true')

  writeRaw('settings/hearing/active-provider', 'browser-web-speech-api')
  writeRaw('settings/hearing/active-model', 'web-speech-api')
  writeRaw('settings/hearing/enabled', 'true')

  writeJson('onboarding/steps', {
    'welcome': { version: 1, outcome: 'done', at: 0 },
    'provider-selection': { version: 1, outcome: 'done', at: 0 },
    'provider-configuration': { version: 1, outcome: 'done', at: 0 },
    'model-selection': { version: 1, outcome: 'done', at: 0 },
    'permissions': { version: 1, outcome: 'done', at: 0 },
  })

  if (reset || absent('airi-cards')) {
    let entries = []
    if (reset && !absent('airi-cards')) {
      try {
        const parsed = JSON.parse(storage.getItem('airi-cards') || '[]')
        if (Array.isArray(parsed)) {
          entries = parsed.filter(entry => Array.isArray(entry) && entry[0] !== cardId)
        }
      }
      catch {
        entries = []
      }
    }

    entries.push([cardId, {
      name: 'Linara',
      version: '1.0.0',
      description: '',
      personality: '',
      scenario: '',
      systemPrompt: prompt,
      greetings: [],
      extensions: {
        airi: {
          contextWindow: -1,
          defaultAvatarModelId: 'default-live2d-avatar-model',
          avatarModels: [{
            id: 'default-live2d-avatar-model',
            displayModelId: 'preset-live2d-1',
            type: 'live2d',
            config: {
              controls: {
                disabledExpressions: [],
                disabledMotions: [],
              },
            },
          }],
          modules: {
            consciousness: { provider: '', model: '' },
            vision: { provider: '', model: '' },
            speech: { provider: '', model: '', voice_id: '' },
            artistry: {
              enabled: false,
              provider: '',
              model: '',
              promptPrefix: '',
              widgetInstruction: '',
              spawnMode: 'bg_widget',
              autonomousEnabled: false,
              autonomousThreshold: 70,
              autonomousTarget: 'assistant',
            },
          },
          agents: {},
        },
      },
    }])

    storage.setItem('airi-cards', JSON.stringify(entries))
    storage.setItem('airi-card-active-id', cardId)
    storage.setItem('airi-card-starter-created', 'true')
    storage.removeItem('airi-card-starter-seed')
  }

  if (!reset)
    return

  try {
    const url = new URL(globalThis.location.href)
    url.searchParams.delete('reset-nas-defaults')
    globalThis.history.replaceState(null, '', url)
  }
  catch {
    // The seeded values stay. The query can be removed by hand.
  }
})()
