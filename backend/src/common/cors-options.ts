export function corsOptions(): {
  origin: string;
  methods: string[];
  allowedHeaders: string[];
} {
  return {
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3001',
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  };
}
