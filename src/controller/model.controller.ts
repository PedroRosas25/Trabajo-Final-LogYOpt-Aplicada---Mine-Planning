// Controlador principal para las rutas relacionadas con el modelo y la integración con IBM Cloud
import { Controller, Post, Get, Param, Body, UploadedFile, UseInterceptors, Query } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ModelService } from '../service/model.service';
import { CosService } from '../service/cos.service';

@Controller('model')
export class ModelController {
  // Inyecta los servicios necesarios
  constructor(
    private readonly modelService: ModelService,
    private readonly cosService: CosService
  ) {}

  /**
   * Sube un archivo CSV a IBM Cloud Object Storage y devuelve una preview de los datos
   * Endpoint: POST /model/upload-data
   */
  @Post('upload-data')
  @UseInterceptors(FileInterceptor('file'))
  async uploadData(@UploadedFile() file: Express.Multer.File) {
    // Sube el archivo a COS
    await this.cosService.uploadFile(file.originalname, file.buffer);
    // Devuelve la preview parseada
    return this.modelService.parseCsv(file);
  }

  /**
   * Ejecuta el modelo en IBM Data Platform según la restricción seleccionada
   * Endpoint: POST /model/execute
   * @param data - Debe incluir la restricción seleccionada
   */
  @Post('execute')
  async executeModel(@Body() data: any) {
    try {
      // Determina el job y spaceId según la restricción
      const restriccion = data.restriccionSeleccionada;
      let jobId = process.env.IBM_JOB_ID;
      let spaceId = process.env.IBM_SPACE_ID;
      if (restriccion === 'Solo obligatorias') {
        jobId = process.env.IBM_JOB_ID_FUNCIONAL;
        spaceId = process.env.IBM_SPACE_ID_FUNCIONAL;
      }
      // Ejecuta el job y retorna el runId y estado
      const result = await this.modelService.runDataPlatformJob(jobId, spaceId);
      return {
        status: 'started',
        runId: result.runId,
        jobStatus: result.status,
        spaceId: spaceId,
      };
    } catch (error) {
      throw error;
    }
  }

  /**
   * Espera la finalización del job y obtiene los resultados desde COS
   * Endpoint: GET /model/wait-results/:runId
   * @param runId - ID de ejecución del job
   * @param spaceId - (opcional) espacio de IBM Cloud
   */
  @Get('wait-results/:runId')
  async waitAndGetResults(@Param('runId') runId: string, @Query('spaceId') spaceId?: string) {
    try {
      return await this.modelService.waitAndGetResults(runId, spaceId);
    } catch (error) {
      throw error;
    }
  }

  /**
   * Devuelve el estado de las variables de entorno necesarias para la integración
   * Endpoint: GET /model/env-check
   */
  @Get('env-check')
  getEnvCheck() {
    return {
      IBM_API_KEY: !!process.env.IBM_API_KEY,
      IBM_JOB_ID: !!process.env.IBM_JOB_ID,
      IBM_SPACE_ID: !!process.env.IBM_SPACE_ID,
      IBM_JOB_ID_FUNCIONAL: !!process.env.IBM_JOB_ID_FUNCIONAL,
      IBM_SPACE_ID_FUNCIONAL: !!process.env.IBM_SPACE_ID_FUNCIONAL,
      COS_BUCKET: !!process.env.COS_BUCKET,
    };
  }
}