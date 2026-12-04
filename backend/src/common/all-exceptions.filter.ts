import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

type HttpResponse = {
  status: (code: number) => { json: (body: unknown) => void };
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<HttpResponse>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionBody = exception.getResponse();
      const body =
        typeof exceptionBody === 'object' && exceptionBody !== null
          ? exceptionBody
          : { statusCode: status, message: exceptionBody };
      response.status(status).json(body);
      return;
    }

    const message = exception instanceof Error ? exception.message : 'Error no previsto';
    const stack = exception instanceof Error ? exception.stack : undefined;
    this.logger.error(message, stack);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      message: 'Error interno del servidor',
    });
  }
}
