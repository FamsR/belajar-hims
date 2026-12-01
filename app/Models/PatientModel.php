<?php

namespace App\Models;
use CodeIgniter\Model;

class PatientModel extends Model
{
    protected $table = "Patients";
    protected $primaryKey = "patient_id";

    protected $allowedFields = [
        'medical_record_number',
        'patient_name',
        'birth_date',
        'gender',
        'address',
        'phone_number'
    ];
}