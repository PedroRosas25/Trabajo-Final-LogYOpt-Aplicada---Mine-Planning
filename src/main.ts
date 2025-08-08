// Importación del core de NestJS para crear la aplicación
import { NestFactory } from '@nestjs/core';
// Importación del módulo principal de la aplicación
import { AppModule } from './app.module';
// Importación del tipo para aplicación Express de NestJS
import { NestExpressApplication } from '@nestjs/platform-express';
// Importación de la utilidad path para manejo de rutas
import { join } from 'path';
// Importación de dotenv para cargar variables de entorno
import * as dotenv from 'dotenv';

// Configuración de variables de entorno desde archivo .env
dotenv.config();

/**
 * Función principal para inicializar y arrancar la aplicación NestJS
 * Esta función es el punto de entrada de la aplicación
 */
async function bootstrap() {
  // Crear la instancia de la aplicación NestJS con Express
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  
  // Configurar archivos estáticos para servir la carpeta public
  // Esto permite servir archivos HTML, CSS, JS e imágenes desde /public
  app.useStaticAssets(join(__dirname, '..', 'public'));
  
  // Iniciar el servidor en el puerto 3000
  await app.listen(3000);
}

// Ejecutar la función bootstrap para arrancar la aplicación
bootstrap();