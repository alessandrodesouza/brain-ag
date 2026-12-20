import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, Logger } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { FarmerRepository } from '../src/infra/db/farmerRepository';
import { FarmRepository } from '../src/infra/db/farmRepository';
import { PrismaService } from '../src/prisma.service';

jest.mock('../src/prisma.service');
jest.mocked(PrismaService);

describe('Request log (e2e)', () => {
  const uuid = 'b7bd191c-6e93-4029-9d42-15be407cb8e9';

  let app: INestApplication;
  let farmerRepository: FarmerRepository;
  let farmRepository: FarmRepository;
  let logged: Promise<string>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    farmerRepository = moduleFixture.get(FarmerRepository);
    farmRepository = moduleFixture.get(FarmRepository);

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  beforeEach(() => {
    jest.restoreAllMocks();
    jest
      .spyOn(farmerRepository, 'getFarmerByDocument')
      .mockResolvedValue(undefined);
    jest.spyOn(farmerRepository, 'getFarmerById').mockResolvedValue(undefined);
    jest.spyOn(farmerRepository, 'createFarmer').mockResolvedValue(uuid);
    jest.spyOn(farmRepository, 'getFarms').mockResolvedValue([]);
    logged = new Promise((resolve) => {
      jest.spyOn(Logger.prototype, 'log').mockImplementation(resolve);
    });
  });

  afterAll(() => app.close());

  it('logs the body field names without their values', async () => {
    await request(app.getHttpServer())
      .post('/farmer')
      .send({ name: 'Maria Teste', document: '292.057.320-95' })
      .expect(201);

    const log = await logged;
    expect(log).toMatch(/^POST \/farmer - Status: 201 - Time: \d+ms/);
    expect(log).toContain('Body fields: ["name","document"]');
    expect(log).not.toContain('Maria');
    expect(log).not.toContain('292');
  });

  it('does not log a document used as a field name', async () => {
    await request(app.getHttpServer())
      .post('/farmer')
      .send({ '29205732095': 'x' })
      .expect(400);

    expect(await logged).toContain('Body fields: ["***"]');
  });

  it.each([
    ['CPF with digits only', '29205732095'],
    ['formatted CPF', '292.057.320-95'],
    ['encoded CNPJ', '33.487.511%2F0001-39'],
  ])('masks a %s in the path', async (_, document) => {
    await request(app.getHttpServer()).get(`/farmer/${document}`).expect(404);

    expect(await logged).toMatch(/^GET \/farmer\/\*\*\* - Status: 404/);
  });

  it('masks an unencoded CNPJ that spans two path segments', async () => {
    await request(app.getHttpServer())
      .get('/farmer/33.487.511/0001-39')
      .expect(404);

    expect(await logged).toMatch(/^GET \/farmer\/\*\*\*\/\*\*\* - /);
  });

  it('keeps UUIDs in the path', async () => {
    await request(app.getHttpServer()).get(`/farmer/${uuid}`).expect(404);

    expect(await logged).toMatch(new RegExp(`^GET /farmer/${uuid} - `));
  });

  it('keeps UUIDs in the query', async () => {
    await request(app.getHttpServer()).get(`/farm?farmer=${uuid}`).expect(200);

    const log = await logged;
    expect(log).toMatch(/^GET \/farm - /);
    expect(log).toContain(`Query: {"farmer":"${uuid}"}`);
  });

  it('masks a document in the query', async () => {
    await request(app.getHttpServer())
      .get('/farm?farmer=292.057.320-95')
      .expect(200);

    const log = await logged;
    expect(log).toContain('Query: {"farmer":"***"}');
    expect(log).not.toContain('292');
  });
});
