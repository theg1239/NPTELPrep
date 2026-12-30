declare namespace Cloudflare {
  interface Env {
    HYPERDRIVE: Hyperdrive;
    COURSE_DATA: R2Bucket;
    ASSETS: Fetcher;
    REPORT_LIMIT: RateLimit;
  }
}
