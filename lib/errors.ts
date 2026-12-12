export class AppError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "AppError";
    this.status = status;
  }
}

export class AlreadyExistsError extends Error {
  constructor() {
    super("already-exists");
    this.name = "AlreadyExistsError";
  }
}

export class ConflictError extends Error {
  constructor() {
    super("conflict");
    this.name = "ConflictError";
  }
}

export class StorageConfigError extends Error {
  constructor() {
    super("storage-config");
    this.name = "StorageConfigError";
  }
}

export class SecretMissingError extends Error {
  constructor() {
    super("secret-missing");
    this.name = "SecretMissingError";
  }
}
