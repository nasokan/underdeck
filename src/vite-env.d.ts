/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Address that seed links point to when the page's own address is not the one people open. */
  readonly VITE_SHARE_BASE?: string;
}
