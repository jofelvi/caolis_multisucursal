import { PrintJobStatus } from '../schemas/print-job.schema';

export class UpdatePrintJobStatusDto {
  status: PrintJobStatus;
  errorMessage?: string;
}
