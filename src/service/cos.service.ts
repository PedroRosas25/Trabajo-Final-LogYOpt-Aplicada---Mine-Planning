// Servicio para interactuar con IBM Cloud Object Storage (COS)
import { Injectable } from '@nestjs/common';
import * as IBM from 'ibm-cos-sdk';
import * as dotenv from 'dotenv';
dotenv.config();

@Injectable()
export class CosService {
  // Instancia del cliente S3 de IBM COS
  private cos: IBM.S3;

  constructor() {
    // Configura el cliente S3 con las variables de entorno
    this.cos = new IBM.S3({
      endpoint: process.env.COS_ENDPOINT,
      apiKeyId: process.env.COS_API_KEY_ID,
      serviceInstanceId: process.env.COS_INSTANCE_CRN,
      accessKeyId: process.env.COS_ACCESS_KEY_ID,
      secretAccessKey: process.env.COS_SECRET_ACCESS_KEY,
      signatureVersion: 'v4',
    });
  }

  /**
   * Sube un archivo al bucket de COS
   * @param fileName - Nombre del archivo
   * @param buffer - Contenido del archivo
   */
  async uploadFile(fileName: string, buffer: Buffer) {
    const bucket = process.env.COS_BUCKET;
    if (!bucket) {
      throw new Error('COS_BUCKET no está definido en las variables de entorno');
    }
    const params = {
      Bucket: bucket,
      Key: fileName,
      Body: buffer,
    };
    return this.cos.upload(params).promise();
  }

  /**
   * Descarga un archivo del bucket de COS
   * @param bucket - Nombre del bucket
   * @param fileName - Nombre del archivo
   * @returns {Promise<Buffer>} - Contenido del archivo
   */
  async downloadFile(bucket: string, fileName: string): Promise<Buffer> {
    const params = {
      Bucket: bucket,
      Key: fileName,
    };
    const data = await this.cos.getObject(params).promise();
    if (!data.Body) {
      throw new Error('No se pudo descargar el archivo de COS');
    }
    return Buffer.isBuffer(data.Body) ? data.Body : Buffer.from(data.Body as any);
  }
} 