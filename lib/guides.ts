export type Guide = {
  path: string;
  title: string;
  description: string;
  updated: string;
  sources: { title: string; url: string }[];
  html: string;
};

declare const __GUIDES__: Guide[];
export const guides = __GUIDES__;
