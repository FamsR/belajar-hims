<h4 class="fw-bold mb-4">Tambah Pasien</h4>

<div class="card border-0 shadow-sm">
    <div class="card-body p-4">

        <form action="<?= base_url('patients/store') ?>" method="post">

            <?= csrf_field() ?>

            <div class="mb-3">
                <label class="form-label">Nomor Rekam Medis</label>
                <input type="text" name="medical_record_number" class="form-control" required>
            </div>

            <div class="mb-3">
                <label class="form-label">Nama Pasien</label>
                <input type="text" name="patient_name" class="form-control" required>
            </div>

            <div class="mb-3">
                <label class="form-label">Tanggal Lahir</label>
                <input type="date" name="birth_date" class="form-control">
            </div>

            <div class="mb-3">
                <label class="form-label">Gender</label>
                <select name="gender" class="form-select">
                    <option value="">Pilih Gender</option>
                    <option value="Laki-Laki">Laki-Laki</option>
                    <option value="Perempuan">Perempuan</option>
                </select>
            </div>

            <div class="mb-3">
                <label class="form-label">Alamat</label>
                <textarea name="address" class="form-control"></textarea>
            </div>

            <div class="mb-3">
                <label class="form-label">Nomor Telepon</label>
                <input type="text" name="phone_number" class="form-control">
            </div>

            <button type="submit" class="btn btn-primary">
                Simpan Pasien
            </button>

            <a href="<?= base_url('patients') ?>" class="btn btn-secondary">
                Batal
            </a>

        </form>
    </div>
</div>