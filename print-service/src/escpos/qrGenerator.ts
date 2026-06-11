import { qrCodeCommands, ESC_ALIGN_CENTER, ESC_ALIGN_LEFT } from './commands';

export function generateQrCode(data: string, moduleSize: number = 4): Buffer {
  return Buffer.concat([
    ESC_ALIGN_CENTER,
    qrCodeCommands.setModel,
    qrCodeCommands.setSize(moduleSize),
    qrCodeCommands.setErrorCorrection(49), // M level
    qrCodeCommands.storeData(data),
    qrCodeCommands.print,
    ESC_ALIGN_LEFT,
  ]);
}
