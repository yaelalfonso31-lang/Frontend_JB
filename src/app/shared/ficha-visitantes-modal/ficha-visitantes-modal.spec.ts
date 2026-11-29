import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FichaVisitantesModal } from './ficha-visitantes-modal';

describe('FichaVisitantesModal', () => {
  let component: FichaVisitantesModal;
  let fixture: ComponentFixture<FichaVisitantesModal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FichaVisitantesModal]
    })
    .compileComponents();

    fixture = TestBed.createComponent(FichaVisitantesModal);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
