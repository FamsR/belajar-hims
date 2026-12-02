<?php

namespace App\Models;

use CodeIgniter\Model;

class VisitModel extends Model
{
    protected $table = 'visits';
    protected $primaryKey = 'visit_id';
    protected $allowedFields = [
        'patient_id',
        'polyclinic_id',
        'visit_date'
    ];
}