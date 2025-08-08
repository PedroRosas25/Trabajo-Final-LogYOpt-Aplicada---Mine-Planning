// Importación del decorador Module de NestJS para definir módulos
import { Module } from '@nestjs/common';
// Importación del controlador principal para manejar las rutas del modelo
import { ModelController } from './controller/model.controller';
// Importación del servicio principal para la lógica de negocio del modelo
import { ModelService } from './service/model.service';
// Importación del servicio para integración con IBM Cloud Object Storage (COS)
import { CosService } from './service/cos.service';

/**
 * Módulo principal de la aplicación Shandong Gold
 * Define la estructura y dependencias de la aplicación NestJS
 */
@Module({
  // Controladores que manejan las peticiones HTTP
  controllers: [ModelController],
  // Servicios que contienen la lógica de negocio y dependencias
  providers: [ModelService, CosService],
})
export class AppModule {}