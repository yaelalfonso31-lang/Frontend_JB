import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EncuestaQrModal } from './encuesta-qr-modal';

describe('EncuestaQrModal', () => {
  let component: EncuestaQrModal;
  let fixture: ComponentFixture<EncuestaQrModal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EncuestaQrModal]
    })
    .compileComponents();

    fixture = TestBed.createComponent(EncuestaQrModal);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
