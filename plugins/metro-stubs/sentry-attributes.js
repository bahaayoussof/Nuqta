// Stands in for `@sentry/conventions/attributes` in the bundle (metro.config.js): the whole package is a
// 340 KB catalogue of 743 names with their documentation, and Sentry's SDK reads only these. The test
// `tests/unit/diagnostics/metroStubs.test.ts` compares this list with the installed SDK, so a Sentry
// upgrade that reads another name fails there and not on a phone.
export const GEN_AI_EMBEDDINGS_INPUT = 'gen_ai.embeddings.input';
export const GEN_AI_INPUT_MESSAGES = 'gen_ai.input.messages';
export const GEN_AI_OPERATION_NAME = 'gen_ai.operation.name';
export const GEN_AI_PROVIDER_NAME = 'gen_ai.provider.name';
export const GEN_AI_REQUEST_FREQUENCY_PENALTY = 'gen_ai.request.frequency_penalty';
export const GEN_AI_REQUEST_MAX_TOKENS = 'gen_ai.request.max_tokens';
export const GEN_AI_REQUEST_MODEL = 'gen_ai.request.model';
export const GEN_AI_REQUEST_PRESENCE_PENALTY = 'gen_ai.request.presence_penalty';
export const GEN_AI_REQUEST_TEMPERATURE = 'gen_ai.request.temperature';
export const GEN_AI_REQUEST_TOP_K = 'gen_ai.request.top_k';
export const GEN_AI_REQUEST_TOP_P = 'gen_ai.request.top_p';
export const GEN_AI_SYSTEM_INSTRUCTIONS = 'gen_ai.system_instructions';
export const GEN_AI_USAGE_CACHE_CREATION_INPUT_TOKENS = 'gen_ai.usage.cache_creation.input_tokens';
export const GEN_AI_USAGE_CACHE_READ_INPUT_TOKENS = 'gen_ai.usage.cache_read.input_tokens';
export const GEN_AI_USAGE_REASONING_OUTPUT_TOKENS = 'gen_ai.usage.reasoning.output_tokens';
export const GRAPHQL_DOCUMENT = 'graphql.document';
export const HTTP_REQUEST_HEADER_KEY_BASE = 'http.request.header';
export const HTTP_URL = 'http.url';
export const PARAMS_KEY_BASE = 'params';
export const SENTRY_OP = 'sentry.op';
export const SENTRY_SDK_NAME = 'sentry.sdk.name';
export const SENTRY_SDK_VERSION = 'sentry.sdk.version';
export const SENTRY_SEGMENT_ID = 'sentry.segment.id';
export const SENTRY_SEGMENT_NAME = 'sentry.segment.name';
export const SENTRY_TRACE_LIFECYCLE = 'sentry.trace_lifecycle';
export const SENTRY_TRANSACTION = 'sentry.transaction';
export const URL_FULL = 'url.full';
export const URL_PATH = 'url.path';
export const URL_PATH_PARAMETER_KEY_BASE = 'url.path.parameter';
export const URL_QUERY = 'url.query';
export const URL_TEMPLATE = 'url.template';
export const USER_AGENT_ORIGINAL = 'user_agent.original';
