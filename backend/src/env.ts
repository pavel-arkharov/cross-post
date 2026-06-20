export type PublishWorkflowParams = {
  postId: string;
};

export type Bindings = {
  APP_ENV: 'development' | 'test' | 'staging' | 'production';
  BOOTSTRAP_API_TOKEN?: string;
  BOOTSTRAP_USER_ID?: string;
  DATABASE_URL?: string;
  HYPERDRIVE?: Hyperdrive;
  MEDIA_BUCKET: R2Bucket;
  PUBLISH_POST: Workflow<PublishWorkflowParams>;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET_NAME: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  INSTAGRAM_ACCOUNT_ID?: string;
  INSTAGRAM_ACCESS_TOKEN?: string;
  META_GRAPH_API_VERSION?: string;
  CREDENTIALS_ENCRYPTION_KEY?: string;
};

export type Variables = {
  userId: string;
};

export type AppContext = {
  Bindings: Bindings;
  Variables: Variables;
};
