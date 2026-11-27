export type Subjects = Record<string, string>

declare module 'claude-code' {
  interface PluginState {
    'shiba-cheer': { subjects: Subjects }
  }
}
