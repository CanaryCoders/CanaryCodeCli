interface ImportMetaEnv {
  readonly CANARYCODE_CHANNEL: string
  readonly CANARYCODE_VERSION?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
