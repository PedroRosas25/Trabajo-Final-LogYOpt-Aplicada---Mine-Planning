// 📁 src/service/model.service.ts
import { Injectable } from '@nestjs/common';
import * as csv from 'csv-parse/sync';
import * as dotenv from 'dotenv';
import { CosService } from './cos.service';
dotenv.config();

@Injectable()
export class ModelService {
  // Inyecta el servicio de COS
  constructor(private readonly cosService: CosService) {}

  /**
   * Parsea un archivo CSV usando punto y coma como delimitador
   * @param file - Archivo CSV subido
   * @returns { data: any[] } - Preview de los datos
   */
  parseCsv(file: Express.Multer.File) {
    // Usar punto y coma como delimitador para los archivos de entrada
    const records = csv.parse(file.buffer.toString(), { columns: true, delimiter: ';' });
    return { data: records };
  }

  /**
   * Ejecuta un job en la API de Data Platform
   * @param jobIdOverride - ID del job a ejecutar (opcional)
   * @param spaceIdOverride - ID del espacio (opcional)
   * @returns {Promise<{runId: string, status: string}>}
   */
  public async runDataPlatformJob(jobIdOverride?: string, spaceIdOverride?: string): Promise<{ runId: string; status: string }> {
    const apiKey = process.env.IBM_API_KEY;
    const jobId = jobIdOverride || process.env.IBM_JOB_ID;
    const spaceId = spaceIdOverride || process.env.IBM_SPACE_ID;
    if (!apiKey || !jobId || !spaceId) {
      throw new Error('Faltan variables de entorno: IBM_API_KEY, IBM_JOB_ID o IBM_SPACE_ID');
    }
    // Obtener token de acceso
    const tokenRes = await fetch('https://iam.cloud.ibm.com/identity/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `apikey=${apiKey}&grant_type=urn:ibm:params:oauth:grant-type:apikey`,
    });
    if (!tokenRes.ok) {
      const errorText = await tokenRes.text();
      throw new Error(`Error ${tokenRes.status} al obtener token: ${errorText}`);
    }
    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;
    // Ejecutar el job en Data Platform
    const url = `https://api.dataplatform.cloud.ibm.com/v2/jobs/${jobId}/runs?space_id=${spaceId}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: '{}', // Body vacío
    });
    const responseText = await response.text();
    if (!response.ok) {
      throw new Error(`Error ${response.status} al ejecutar el job: ${responseText}`);
    }
    const result = JSON.parse(responseText);
    // El runId está en result.metadata?.asset_id o en result.entity?.job_run?.runtime_job_id
    const runId = result.metadata?.asset_id || result.entity?.job_run?.runtime_job_id;
    if (!runId) {
      throw new Error('No se pudo obtener el runId del job ejecutado');
    }
    return { runId, status: result.entity?.job_run?.state || 'unknown' };
  }

  /**
   * Espera la finalización del job y obtiene los resultados desde COS
   * @param runId - ID de ejecución del job
   * @param spaceIdOverride - ID del espacio (opcional)
   * @returns {Promise<any>} - Tablas de resultados
   */
  public async waitAndGetResults(runId: string, spaceIdOverride?: string): Promise<any> {
    let attempts = 0;
    const maxAttempts = 120; // 20 minutos máximo (120 * 10 segundos)
    const checkInterval = 10000; // 10 segundos
    while (attempts < maxAttempts) {
      try {
        // Verificar el estado usando Data Platform API
        const status = await this.checkDataPlatformJobStatus(runId, spaceIdOverride);
        if (status === 'Completed') {
          // Si el job terminó, descarga los resultados
          return await this.downloadResultsFromBucket();
        } 
        if (status === 'Failed') {
          throw new Error('Job falló');
        }
        if (status === 'Canceled' || status === 'Cancelled') {
          throw new Error('El job fue cancelado');
        }
        // Estados que indican que el job está en progreso
        const validRunningStates = ['Running', 'Queued', 'Starting', 'In Progress'];
        if (!validRunningStates.includes(status)) {
          // Estado inesperado, pero continuamos
        }
        await new Promise(resolve => setTimeout(resolve, checkInterval));
        attempts++;
      } catch (error) {
        // Si es un error de red o temporal, reintentamos
        if (attempts < 3) {
          await new Promise(resolve => setTimeout(resolve, 5000));
          attempts++;
          continue;
        }
        throw error;
      }
    }
    throw new Error(`Timeout: El job no se completó en ${maxAttempts * checkInterval / 1000 / 60} minutos`);
  }

  /**
   * Verifica el estado de un job en Data Platform
   * @param runId - ID de ejecución del job
   * @param spaceIdOverride - ID del espacio (opcional)
   * @returns {Promise<string>} - Estado del job
   */
  private async checkDataPlatformJobStatus(runId: string, spaceIdOverride?: string): Promise<string> {
    const apiKey = process.env.IBM_API_KEY;
    const spaceId = spaceIdOverride || process.env.IBM_SPACE_ID;
    if (!apiKey || !spaceId) {
      throw new Error('Faltan variables de entorno: IBM_API_KEY o IBM_SPACE_ID');
    }
    // Obtener token de acceso
    const tokenRes = await fetch('https://iam.cloud.ibm.com/identity/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `apikey=${apiKey}&grant_type=urn:ibm:params:oauth:grant-type:apikey`,
    });
    if (!tokenRes.ok) {
      const errorText = await tokenRes.text();
      throw new Error(`Error ${tokenRes.status} al obtener token: ${errorText}`);
    }
    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;
    // Consultar el estado del job
    const url = `https://api.dataplatform.cloud.ibm.com/v2/assets/${runId}?space_id=${spaceId}`;
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    });
    if (!response.ok) {
      throw new Error(`Error ${response.status} al consultar el estado: ${await response.text()}`);
    }
    const result = await response.json();
    return result.entity?.job_run?.state || 'Unknown';
  }

  /**
   * Descarga los archivos de resultados desde el bucket de COS
   * @returns {Promise<any>} - Tablas de resultados
   */
  private async downloadResultsFromBucket(): Promise<any> {
    const bucket = process.env.COS_BUCKET;
    if (!bucket) {
      throw new Error('Variable de entorno COS_BUCKET no está definida');
    }
    // Estructura de las tablas de resultados
    const solutionTables = {
      BlendSolution: [],
      OreSolution: [],
      OpenSolution: [],
      WorkSolution: [],
    };
    try {
      // Descargar cada archivo de solución del bucket
      const files = ['BlendSolution.csv', 'OreSolution.csv', 'OpenSolution.csv', 'WorkSolution.csv'];
      for (const fileName of files) {
        try {
          const buffer = await this.cosService.downloadFile(bucket, fileName);
          const csvText = buffer.toString('utf-8');
          const rows = csv.parse(csvText, { columns: true, delimiter: ',' });
          const tableKey = fileName.replace('.csv', '');
          (solutionTables as any)[tableKey] = rows;
        } catch (e) {
          // Si no se puede descargar un archivo, deja la tabla vacía
          const tableKey = fileName.replace('.csv', '');
          (solutionTables as any)[tableKey] = [];
        }
      }
      return solutionTables;
    } catch (error) {
      throw error;
    }
  }
}