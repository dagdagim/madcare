export class HttpError extends Error {
  constructor(public status: number, message: string, public extra: object = {}) {
    super(message);
  }
}
